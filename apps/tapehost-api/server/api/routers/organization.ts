import { resolvePublicWebOrigin } from "@tapehost/server/constants/tapehost-public-urls";
import { db } from "@tapehost/server/db";
import {
	deleteOrganization,
	hasValidLicense,
	IS_CLOUD,
	sendInvitationEmail,
} from "@tapehost/server/index";
import {
	notifyNewOrganizationOwner,
	notifyOwnerMemberLeft,
} from "@tapehost/server/lib/organization-owner-notify";
import {
	OrganizationOwnershipTransferError,
	reassignDefaultMembershipAfterLeave,
	transferOrganizationOwnership,
} from "@tapehost/server/lib/organization-membership-default";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, exists, inArray, ne } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { audit } from "@/server/api/utils/audit";
import {
	assertMemberLimit,
	assertOrganizationLimit,
} from "@/server/api/utils/plan-limits";
import {
	invitation,
	member,
	organization,
	organizationRole,
	session as sessionTable,
	user,
} from "@/server/db/schema";
import { slugify } from "@/lib/slug";
import { createTRPCRouter, protectedProcedure, withPermission } from "../trpc";

const organizationSlugSchema = z
	.string()
	.min(1)
	.max(64)
	.regex(
		/^[a-z0-9]+(?:-[a-z0-9]+)*$/,
		"Use lowercase letters, numbers, and hyphens only",
	);

async function ensureOrganizationSlugAvailable(
	slug: string,
	exceptOrganizationId?: string,
) {
	const slugValue = slug.trim();
	const taken = await db.query.organization.findFirst({
		where: eq(organization.slug, slugValue),
		columns: { id: true },
	});
	if (taken && taken.id !== exceptOrganizationId) {
		throw new TRPCError({
			code: "CONFLICT",
			message: "Organization slug is already taken",
		});
	}
	return slugValue;
}

async function resolveOrganizationSlug(
	requestedSlug: string | undefined,
	name: string,
) {
	const fromInput = requestedSlug?.trim();
	const candidate = (fromInput || slugify(name) || "").slice(0, 64);
	const slugValue = candidate || nanoid(10);
	return ensureOrganizationSlugAvailable(slugValue);
}

async function insertOrganizationInvitation(input: {
	organizationId: string;
	organizationName: string;
	email: string;
	role: string;
	inviterId: string;
}) {
	const email = input.email.toLowerCase();
	const existingUser = await db.query.user.findFirst({
		where: eq(user.email, email),
	});
	if (existingUser) {
		const existingMember = await db.query.member.findFirst({
			where: and(
				eq(member.organizationId, input.organizationId),
				eq(member.userId, existingUser.id),
			),
		});
		if (existingMember) {
			throw new TRPCError({
				code: "CONFLICT",
				message: "User is already a member of this organization",
			});
		}
	}
	const existingInvitation = await db.query.invitation.findFirst({
		where: and(
			eq(invitation.organizationId, input.organizationId),
			eq(invitation.email, email),
			eq(invitation.status, "pending"),
		),
	});
	if (existingInvitation) {
		throw new TRPCError({
			code: "CONFLICT",
			message: "An invitation has already been sent to this email",
		});
	}
	if (input.role === "owner") {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Cannot invite a user with the owner role",
		});
	}
	const [created] = await db
		.insert(invitation)
		.values({
			id: nanoid(),
			organizationId: input.organizationId,
			email,
			role: input.role as "admin" | "member",
			status: "pending",
			expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
			inviterId: input.inviterId,
		})
		.returning();
	if (IS_CLOUD && created) {
		const appOrigin =
			process.env.TAPEHOST_PUBLIC_URL?.trim() ||
			process.env.BETTER_AUTH_URL?.trim() ||
			(process.env.NODE_ENV === "development"
				? "http://localhost:5173"
				: resolvePublicWebOrigin(process.env));
		const inviteLink = `${appOrigin.replace(/\/$/, "")}/invitation?token=${created.id}`;
		await sendInvitationEmail({
			email,
			inviteLink,
			organizationName: input.organizationName,
		}).catch((error) => {
			console.error("Failed to send invitation email:", error);
		});
	}
	return created;
}

const memberHasOwnerRole = (role: string) =>
	role
		.split(",")
		.map((r) => r.trim())
		.includes("owner");

const isOrganizationOwnerForUser = (input: {
	orgOwnerId: string;
	memberRole: string;
	userId: string;
}) =>
	input.orgOwnerId === input.userId ||
	memberHasOwnerRole(input.memberRole);

const memberDisplayLabel = (memberUser: {
	name?: string | null;
	firstName?: string | null;
	lastName?: string | null;
	email: string;
}) => {
	const fullName = [memberUser.firstName, memberUser.lastName]
		.map((part) => part?.trim())
		.filter(Boolean)
		.join(" ");
	return (
		memberUser.name?.trim() ||
		fullName ||
		memberUser.email.split("@")[0] ||
		"Member"
	);
};

export const organizationRouter = createTRPCRouter({
	create: protectedProcedure
		.input(
			z.object({
				name: z.string().min(1),
				logo: z.string().optional(),
				slug: organizationSlugSchema.optional(),
				inviteEmails: z.array(z.string().email()).max(25).optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			if (ctx.user.role !== "owner" && ctx.user.role !== "admin" && !IS_CLOUD) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Only the organization owner can create an organization",
				});
			}

			if (IS_CLOUD) {
				await assertOrganizationLimit(ctx.user.id);
			}

			const orgSlug = await resolveOrganizationSlug(input.slug, input.name);
			const { inviteEmails: _inviteEmails, slug: _slug, ...orgFields } =
				input;
			const result = await db
				.insert(organization)
				.values({
					...orgFields,
					slug: orgSlug,
					createdAt: new Date(),
					ownerId: ctx.user.id,
				})
				.returning()
				.then((res) => res[0]);

			if (!result) {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "Failed to create organization",
				});
			}

			// Check if this is the user's first organization
			const existingMemberships = await db.query.member.findMany({
				where: eq(member.userId, ctx.user.id),
			});

			await db.insert(member).values({
				organizationId: result.id,
				role: "owner",
				createdAt: new Date(),
				userId: ctx.user.id,
			});
			await audit(ctx, {
				action: "create",
				resourceType: "organization",
				resourceId: result.id,
				resourceName: result.name,
			});

			const invites = input.inviteEmails ?? [];
			for (const inviteEmail of invites) {
				try {
					await insertOrganizationInvitation({
						organizationId: result.id,
						organizationName: result.name,
						email: inviteEmail,
						role: "member",
						inviterId: ctx.user.id,
					});
				} catch (error) {
					if (
						error instanceof TRPCError &&
						error.code === "CONFLICT"
					) {
						continue;
					}
					throw error;
				}
			}

			return result;
		}),
	all: protectedProcedure.query(async ({ ctx }) => {
		const memberResult = await db.query.organization.findMany({
			where: (organization) =>
				exists(
					db
						.select()
						.from(member)
						.where(
							and(
								eq(member.organizationId, organization.id),
								eq(member.userId, ctx.user.id),
							),
						),
				),
			with: {
				members: {
					where: eq(member.userId, ctx.user.id),
				},
			},
		});
		return memberResult;
	}),
	one: protectedProcedure
		.input(
			z.object({
				organizationId: z.string(),
			}),
		)
		.query(async ({ ctx, input }) => {
			// Verify user is a member of this organization
			const userMember = await db.query.member.findFirst({
				where: and(
					eq(member.organizationId, input.organizationId),
					eq(member.userId, ctx.user.id),
				),
			});

			if (!userMember) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You are not a member of this organization",
				});
			}

			return await db.query.organization.findFirst({
				where: eq(organization.id, input.organizationId),
			});
		}),
	update: protectedProcedure
		.input(
			z.object({
				organizationId: z.string(),
				name: z.string().min(1),
				logo: z.string().optional(),
				slug: organizationSlugSchema.optional(),
				defaultRole: z.string().min(1).nullable().optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			// First, verify the organization exists
			const org = await db.query.organization.findFirst({
				where: eq(organization.id, input.organizationId),
			});

			if (!org) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			// Verify user is a member of this organization
			const userMember = await db.query.member.findFirst({
				where: and(
					eq(member.organizationId, input.organizationId),
					eq(member.userId, ctx.user.id),
				),
			});

			if (!userMember) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You are not a member of this organization",
				});
			}

			// Only owners can update the organization
			// Verify the user is either the organization owner or has the owner role
			const isOwner =
				org.ownerId === ctx.user.id || userMember.role === "owner";

			if (!isOwner) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Only the organization owner can update it",
				});
			}

			if (input.defaultRole !== undefined && input.defaultRole !== null) {
				if (input.defaultRole === "owner") {
					throw new TRPCError({
						code: "FORBIDDEN",
						message: "Cannot set owner as the default role",
					});
				}

				if (!["admin", "member"].includes(input.defaultRole)) {
					const customRole = await db.query.organizationRole.findFirst({
						where: and(
							eq(organizationRole.organizationId, input.organizationId),
							eq(organizationRole.role, input.defaultRole),
						),
					});

					if (!customRole) {
						throw new TRPCError({
							code: "NOT_FOUND",
							message: `Role "${input.defaultRole}" not found`,
						});
					}

					if (!(await hasValidLicense(input.organizationId))) {
						throw new TRPCError({
							code: "FORBIDDEN",
							message:
								"Setting a custom role as default requires a valid enterprise license",
						});
					}
				}
			}

			const slug =
				input.slug === undefined
					? undefined
					: await ensureOrganizationSlugAvailable(
							input.slug,
							input.organizationId,
						);

			const result = await db
				.update(organization)
				.set({
					name: input.name,
					logo: input.logo,
					...(slug !== undefined && { slug }),
					...(input.defaultRole !== undefined && {
						defaultRole: input.defaultRole,
					}),
				})
				.where(eq(organization.id, input.organizationId))
				.returning();
			await audit(ctx, {
				action: "update",
				resourceType: "organization",
				resourceId: input.organizationId,
				resourceName: input.name,
			});
			return result[0];
		}),
	delete: protectedProcedure
		.input(
			z.object({
				organizationId: z.string(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			// First, verify the organization exists
			const org = await db.query.organization.findFirst({
				where: eq(organization.id, input.organizationId),
			});

			if (!org) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			// Verify user is a member of this organization
			const userMember = await db.query.member.findFirst({
				where: and(
					eq(member.organizationId, input.organizationId),
					eq(member.userId, ctx.user.id),
				),
			});

			if (!userMember) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You are not a member of this organization",
				});
			}

			// Only owners can delete the organization
			// Verify the user is either the organization owner or has the owner role
			const isOwner =
				org.ownerId === ctx.user.id || userMember.role === "owner";

			if (!isOwner) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Only the organization owner can delete it",
				});
			}

			const ownerOrgs = await db.query.organization.findMany({
				where: eq(organization.ownerId, ctx.user.id),
			});

			if (ownerOrgs.length <= 1) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message:
						"You must maintain at least one organization where you are the owner",
				});
			}

			await reassignDefaultMembershipAfterLeave(
				ctx.user.id,
				input.organizationId,
				{ isOrgOwnerLeave: true },
			);

			const result = await deleteOrganization(input.organizationId);

			if (ctx.session.activeOrganizationId === input.organizationId) {
				const fallback = await db.query.member.findFirst({
					where: eq(member.userId, ctx.user.id),
					orderBy: [desc(member.isDefault), desc(member.createdAt)],
				});
				await db
					.update(sessionTable)
					.set({
						activeOrganizationId: fallback?.organizationId ?? null,
					})
					.where(eq(sessionTable.id, ctx.session.id));
			}

			await audit(ctx, {
				action: "delete",
				resourceType: "organization",
				resourceId: input.organizationId,
				resourceName: org.name,
			});
			return result;
		}),
	leaveSuccessors: protectedProcedure
		.input(
			z.object({
				organizationId: z.string().min(1),
			}),
		)
		.query(async ({ ctx, input }) => {
			const org = await db.query.organization.findFirst({
				where: eq(organization.id, input.organizationId),
			});
			if (!org) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			const membership = await db.query.member.findFirst({
				where: and(
					eq(member.organizationId, input.organizationId),
					eq(member.userId, ctx.user.id),
				),
			});
			if (!membership) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You are not a member of this organization",
				});
			}

			if (
				!isOrganizationOwnerForUser({
					orgOwnerId: org.ownerId,
					memberRole: membership.role,
					userId: ctx.user.id,
				})
			) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Only the organization owner can list leave successors",
				});
			}

			const others = await db.query.member.findMany({
				where: and(
					eq(member.organizationId, input.organizationId),
					ne(member.userId, ctx.user.id),
				),
				with: { user: true },
				orderBy: [asc(member.createdAt)],
			});

			return others.map((row) => ({
				memberId: row.id,
				userId: row.userId,
				role: row.role,
				label: memberDisplayLabel(row.user),
			}));
		}),
	inviteMember: withPermission("member", "create")
		.input(
			z.object({
				email: z.string().email(),
				role: z.string().min(1),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const orgId = ctx.session.activeOrganizationId;
			const email = input.email.toLowerCase();

			if (IS_CLOUD) {
				await assertMemberLimit(orgId);
			}

			// Check if user is already a member
			const existingUser = await db.query.user.findFirst({
				where: eq(user.email, email),
			});

			if (existingUser) {
				const existingMember = await db.query.member.findFirst({
					where: and(
						eq(member.organizationId, orgId),
						eq(member.userId, existingUser.id),
					),
				});

				if (existingMember) {
					throw new TRPCError({
						code: "CONFLICT",
						message: "User is already a member of this organization",
					});
				}
			}

			// Check for pending invitation
			const existingInvitation = await db.query.invitation.findFirst({
				where: and(
					eq(invitation.organizationId, orgId),
					eq(invitation.email, email),
					eq(invitation.status, "pending"),
				),
			});

			if (existingInvitation) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "An invitation has already been sent to this email",
				});
			}

			// Owner role is non-delegable — no one can invite as owner
			if (input.role === "owner") {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Cannot invite a user with the owner role",
				});
			}

			if (IS_CLOUD && input.role !== "member") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: 'Invites must use the "member" role',
				});
			}

			if (
				!IS_CLOUD &&
				input.role === "admin" &&
				ctx.user.role !== "owner" &&
				ctx.user.role !== "admin"
			) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Only owners and admins can invite a user as admin",
				});
			}

			if (!IS_CLOUD && !["owner", "admin", "member"].includes(input.role)) {
				const customRole = await db.query.organizationRole.findFirst({
					where: and(
						eq(organizationRole.organizationId, orgId),
						eq(organizationRole.role, input.role),
					),
				});

				if (!customRole) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: `Role "${input.role}" not found`,
					});
				}
			}

			const [created] = await db
				.insert(invitation)
				.values({
					id: nanoid(),
					organizationId: orgId,
					email,
					role: input.role as any,
					status: "pending",
					expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
					inviterId: ctx.user.id,
				})
				.returning();

			if (IS_CLOUD && created) {
				const appOrigin =
					process.env.TAPEHOST_PUBLIC_URL?.trim() ||
					process.env.BETTER_AUTH_URL?.trim() ||
					(process.env.NODE_ENV === "development"
						? "http://localhost:5173"
						: resolvePublicWebOrigin(process.env));
				const inviteLink = `${appOrigin.replace(/\/$/, "")}/invitation?token=${created.id}`;

				const org = await db.query.organization.findFirst({
					where: eq(organization.id, orgId),
				});

				await sendInvitationEmail({
					email,
					inviteLink,
					organizationName: org?.name || "organization",
				}).catch((error) => {
					console.error("Failed to send invitation email:", error);
				});
			}

			await audit(ctx, {
				action: "create",
				resourceType: "organization",
				resourceId: created?.id,
				resourceName: email,
				metadata: { type: "inviteMember", role: input.role },
			});
			return created;
		}),

	allInvitations: withPermission("member", "create").query(async ({ ctx }) => {
		return await db.query.invitation.findMany({
			where: and(
				eq(invitation.organizationId, ctx.session.activeOrganizationId),
				inArray(invitation.status, ["pending", "rejected"]),
			),
			orderBy: [desc(invitation.createdAt)],
		});
	}),
	removeInvitation: withPermission("member", "create")
		.input(z.object({ invitationId: z.string() }))
		.mutation(async ({ ctx, input }) => {
			const invitationResult = await db.query.invitation.findFirst({
				where: eq(invitation.id, input.invitationId),
			});

			if (!invitationResult) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Invitation not found",
				});
			}

			if (
				invitationResult?.organizationId !== ctx.session.activeOrganizationId
			) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You are not allowed to remove this invitation",
				});
			}

			const result = await db
				.delete(invitation)
				.where(eq(invitation.id, input.invitationId));
			await audit(ctx, {
				action: "delete",
				resourceType: "organization",
				resourceId: input.invitationId,
				resourceName: invitationResult.email,
				metadata: { type: "removeInvitation" },
			});
			return result;
		}),
	updateMemberRole: withPermission("member", "update")
		.input(
			z.object({
				memberId: z.string(),
				role: z.string().min(1),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			// Fetch the target member
			const target = await db.query.member.findFirst({
				where: eq(member.id, input.memberId),
				with: { user: true },
			});

			if (!target) {
				throw new TRPCError({ code: "NOT_FOUND", message: "Member not found" });
			}

			if (target.organizationId !== ctx.session.activeOrganizationId) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You are not allowed to update this member's role",
				});
			}

			// Prevent users from changing their own role
			if (target.userId === ctx.user.id) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You cannot change your own role",
				});
			}

			// Owner role is nontransferable - cannot change to or from owner
			if (target.role === "owner" || input.role === "owner") {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "The owner role is nontransferable",
				});
			}

			// Only owners can change admin roles
			// Admins can only change member roles
			if (ctx.user.role === "admin" && target.role === "admin") {
				throw new TRPCError({
					code: "FORBIDDEN",
					message:
						"Only the organization owner can change admin roles. Admins can only modify member roles.",
				});
			}

			const callerIsPrivileged =
				ctx.user.role === "owner" || ctx.user.role === "admin";
			if (
				!callerIsPrivileged &&
				(input.role === "admin" || target.role === "admin")
			) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Only owners and admins can assign or change the admin role",
				});
			}

			if (IS_CLOUD && input.role !== "member") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: 'Only the "member" role is supported',
				});
			}

			// If assigning a custom role (not admin/member), verify it exists
			if (
				!IS_CLOUD &&
				input.role !== "admin" &&
				input.role !== "member"
			) {
				const customRole = await db.query.organizationRole.findFirst({
					where: and(
						eq(
							organizationRole.organizationId,
							ctx.session.activeOrganizationId,
						),
						eq(organizationRole.role, input.role),
					),
				});

				if (!customRole) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: `Custom role "${input.role}" not found`,
					});
				}
			}

			// Update the target member's role
			await db
				.update(member)
				.set({ role: input.role })
				.where(eq(member.id, input.memberId));

			await audit(ctx, {
				action: "update",
				resourceType: "user",
				resourceId: target.userId,
				resourceName: target.user.email,
				metadata: { before: target.role, after: input.role },
			});
			return true;
		}),
	leave: protectedProcedure
		.input(
			z.object({
				organizationId: z.string().min(1),
				newOwnerUserId: z.string().min(1).optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const org = await db.query.organization.findFirst({
				where: eq(organization.id, input.organizationId),
			});
			if (!org) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Organization not found",
				});
			}

			const membership = await db.query.member.findFirst({
				where: and(
					eq(member.organizationId, input.organizationId),
					eq(member.userId, ctx.user.id),
				),
			});
			if (!membership) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Member not found",
				});
			}

			const isOwner = isOrganizationOwnerForUser({
				orgOwnerId: org.ownerId,
				memberRole: membership.role,
				userId: ctx.user.id,
			});

			const refreshActiveSessionIfNeeded = async () => {
				if (ctx.session.activeOrganizationId !== input.organizationId) {
					return;
				}
				const fallback = await db.query.member.findFirst({
					where: eq(member.userId, ctx.user.id),
					orderBy: [desc(member.isDefault), desc(member.createdAt)],
				});
				await db
					.update(sessionTable)
					.set({
						activeOrganizationId: fallback?.organizationId ?? null,
					})
					.where(eq(sessionTable.id, ctx.session.id));
			};

			if (!isOwner) {
				await reassignDefaultMembershipAfterLeave(
					ctx.user.id,
					input.organizationId,
					{ isOrgOwnerLeave: false },
				);

				await notifyOwnerMemberLeft({
					organizationId: input.organizationId,
					memberUserId: ctx.user.id,
					memberRole: membership.role,
				});

				await db
					.delete(member)
					.where(
						and(
							eq(member.organizationId, input.organizationId),
							eq(member.userId, ctx.user.id),
						),
					);

				await refreshActiveSessionIfNeeded();

				await audit(ctx, {
					action: "delete",
					resourceType: "user",
					resourceId: ctx.user.id,
					resourceName: ctx.user.email,
					metadata: {
						type: "leaveOrganization",
						organizationId: input.organizationId,
						organizationName: org.name,
					},
				});

				return { success: true as const };
			}

			const ownerOrgs = await db.query.organization.findMany({
				where: eq(organization.ownerId, ctx.user.id),
			});
			if (ownerOrgs.length <= 1) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message:
						"You must maintain at least one organization where you are the owner",
				});
			}

			const otherMembers = await db.query.member.findMany({
				where: and(
					eq(member.organizationId, input.organizationId),
					ne(member.userId, ctx.user.id),
				),
			});

			if (otherMembers.length > 0) {
				if (!input.newOwnerUserId) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Select a member to transfer ownership to",
					});
				}
				const successor = otherMembers.find(
					(row) => row.userId === input.newOwnerUserId,
				);
				if (!successor) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message:
							"Selected user is not a member of this organization",
					});
				}

				await reassignDefaultMembershipAfterLeave(
					ctx.user.id,
					input.organizationId,
					{ isOrgOwnerLeave: true },
				);

				try {
					await transferOrganizationOwnership(
						input.organizationId,
						input.newOwnerUserId,
						ctx.user.id,
					);
				} catch (error) {
					if (error instanceof OrganizationOwnershipTransferError) {
						throw new TRPCError({
							code: "BAD_REQUEST",
							message: error.message,
						});
					}
					throw error;
				}

				await notifyNewOrganizationOwner({
					organizationId: input.organizationId,
					previousOwnerUserId: ctx.user.id,
					newOwnerUserId: input.newOwnerUserId,
				});

				await db
					.delete(member)
					.where(
						and(
							eq(member.organizationId, input.organizationId),
							eq(member.userId, ctx.user.id),
						),
					);

				await refreshActiveSessionIfNeeded();

				await audit(ctx, {
					action: "delete",
					resourceType: "user",
					resourceId: ctx.user.id,
					resourceName: ctx.user.email,
					metadata: {
						type: "leaveOrganization",
						organizationId: input.organizationId,
						organizationName: org.name,
						transferredOwnershipToUserId: input.newOwnerUserId,
					},
				});

				return { success: true as const };
			}

			await reassignDefaultMembershipAfterLeave(
				ctx.user.id,
				input.organizationId,
				{ isOrgOwnerLeave: true },
			);

			await deleteOrganization(input.organizationId);
			await refreshActiveSessionIfNeeded();

			await audit(ctx, {
				action: "delete",
				resourceType: "organization",
				resourceId: input.organizationId,
				resourceName: org.name,
				metadata: {
					type: "leaveOrganization",
					organizationId: input.organizationId,
					organizationName: org.name,
					deletedEmptyOrganization: true,
				},
			});

			return { success: true as const };
		}),
	setDefault: protectedProcedure
		.input(
			z.object({
				organizationId: z.string().min(1),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			// Verify user is a member of this organization
			const userMember = await db.query.member.findFirst({
				where: and(
					eq(member.organizationId, input.organizationId),
					eq(member.userId, ctx.user.id),
				),
			});

			if (!userMember) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "You are not a member of this organization",
				});
			}

			// First, unset all defaults for this user
			await db
				.update(member)
				.set({ isDefault: false })
				.where(eq(member.userId, ctx.user.id));

			// Then set this organization as default
			await db
				.update(member)
				.set({ isDefault: true })
				.where(
					and(
						eq(member.organizationId, input.organizationId),
						eq(member.userId, ctx.user.id),
					),
				);

			await audit(ctx, {
				action: "update",
				resourceType: "organization",
				resourceId: input.organizationId,
				metadata: { type: "setDefault" },
			});
			return { success: true };
		}),
	active: protectedProcedure.query(async ({ ctx }) => {
		if (!ctx.session.activeOrganizationId) {
			return null;
		}

		return await db.query.organization.findFirst({
			where: eq(organization.id, ctx.session.activeOrganizationId),
		});
	}),
});
