import { and, desc, eq, inArray, like } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import { auditLog } from "../db/schema";
import {
	sendInvitationDeclinedOwnerEmail,
	sendMemberJoinedNotificationEmail,
	sendMemberLeftOwnerEmail,
	sendOrganizationOwnershipTransferredEmail,
} from "../verification/send-verification-email";
import { auditUserEmailLabel, isDeliverableUserEmail } from "./wallet-auth/user-contact";

const displayNameFromUser = (user: {
	name?: string | null;
	firstName?: string | null;
	lastName?: string | null;
	email: string;
}) => {
	const fullName = [user.firstName, user.lastName]
		.map((part) => part?.trim())
		.filter(Boolean)
		.join(" ");
	return (
		user.name?.trim() ||
		fullName ||
		user.email.split("@")[0] ||
		"A member"
	);
};

export type OrganizationTeamNotificationEvent =
	| "invitationAccepted"
	| "invitationDeclined"
	| "memberLeft"
	| "ownershipTransferred";

export async function recordOrganizationTeamEvent(input: {
	organizationId: string;
	organizationName: string;
	event: OrganizationTeamNotificationEvent;
	actorUserId: string;
	actorLabel: string;
	memberRole?: string;
	invitationEmail?: string;
}) {
	try {
		await db.insert(auditLog).values({
			organizationId: input.organizationId,
			userId: input.actorUserId,
			userEmail: input.actorLabel,
			userRole: "member",
			action: input.event === "memberLeft" ? "delete" : "update",
			resourceType: "user",
			resourceName: input.actorLabel,
			metadata: JSON.stringify({
				teamNotification: true,
				event: input.event,
				organizationName: input.organizationName,
				memberRole: input.memberRole,
				invitationEmail: input.invitationEmail,
			}),
		});
	} catch (error) {
		console.error("Failed to record team notification:", error);
	}
}

const teamEventMessage = (
	event: OrganizationTeamNotificationEvent,
	actorLabel: string,
	organizationName: string,
	memberRole?: string,
	invitationEmail?: string,
) => {
	switch (event) {
		case "invitationAccepted":
			return `${actorLabel} joined ${organizationName} as ${memberRole ?? "member"}`;
		case "invitationDeclined":
			return `${actorLabel} declined an invitation to ${organizationName}${
				invitationEmail ? ` (${invitationEmail})` : ""
			}`;
		case "memberLeft":
			return `${actorLabel} left ${organizationName}`;
		case "ownershipTransferred":
			return `${actorLabel} transferred ownership of ${organizationName} to you`;
	}
};

export async function listTeamNotificationsForOrgOwner(ownerUserId: string) {
	const ownedOrgs = await db
		.select({
			id: schema.organization.id,
			name: schema.organization.name,
		})
		.from(schema.organization)
		.where(eq(schema.organization.ownerId, ownerUserId));

	const orgIds = ownedOrgs.map((org) => org.id);
	if (orgIds.length === 0) return [];

	const rows = await db
		.select()
		.from(auditLog)
		.where(
			and(
				inArray(auditLog.organizationId, orgIds),
				like(auditLog.metadata, '%"teamNotification":true%'),
			),
		)
		.orderBy(desc(auditLog.createdAt))
		.limit(40);

	return rows
		.map((row) => {
			if (!row.metadata) return null;
			let parsed: {
				teamNotification?: boolean;
				event?: OrganizationTeamNotificationEvent;
				organizationName?: string;
				memberRole?: string;
				invitationEmail?: string;
			};
			try {
				parsed = JSON.parse(row.metadata) as typeof parsed;
			} catch {
				return null;
			}
			if (!parsed.teamNotification || !parsed.event) return null;
			const organizationName =
				parsed.organizationName ??
				ownedOrgs.find((o) => o.id === row.organizationId)?.name ??
				"your organization";
			const actorLabel = row.resourceName ?? row.userEmail;
			return {
				id: row.id,
				event: parsed.event,
				organizationId: row.organizationId ?? "",
				organizationName,
				actorLabel,
				createdAt: row.createdAt,
				message: teamEventMessage(
					parsed.event,
					actorLabel,
					organizationName,
					parsed.memberRole,
					parsed.invitationEmail,
				),
			};
		})
		.filter((item): item is NonNullable<typeof item> => item !== null);
}

const notifyOwner = async (
	organizationId: string,
	send: (input: {
		ownerEmail: string;
		organizationName: string;
	}) => Promise<void>,
) => {
	const org = await db.query.organization.findFirst({
		where: eq(schema.organization.id, organizationId),
	});
	if (!org) return;

	const ownerUser = await db.query.user.findFirst({
		where: eq(schema.user.id, org.ownerId),
	});
	if (!ownerUser || !isDeliverableUserEmail(ownerUser.email)) return;

	await send({
		ownerEmail: ownerUser.email,
		organizationName: org.name,
	}).catch((error) => {
		console.error("Failed to notify organization owner:", error);
	});
};

export async function notifyOwnerInvitationAccepted(input: {
	organizationId: string;
	memberUserId: string;
	memberRole: string;
}) {
	const memberUser = await db.query.user.findFirst({
		where: eq(schema.user.id, input.memberUserId),
	});
	if (!memberUser) return;

	const org = await db.query.organization.findFirst({
		where: eq(schema.organization.id, input.organizationId),
	});
	if (!org || org.ownerId === input.memberUserId) return;

	const actorLabel = displayNameFromUser(memberUser);
	await recordOrganizationTeamEvent({
		organizationId: org.id,
		organizationName: org.name,
		event: "invitationAccepted",
		actorUserId: input.memberUserId,
		actorLabel,
		memberRole: input.memberRole,
	});

	await notifyOwner(input.organizationId, async ({ ownerEmail, organizationName }) => {
		await sendMemberJoinedNotificationEmail({
			ownerEmail,
			organizationName,
			memberName: displayNameFromUser(memberUser),
			memberEmail: auditUserEmailLabel(memberUser),
			memberRole: input.memberRole,
		});
	});
}

export async function notifyOwnerInvitationDeclined(input: {
	organizationId: string;
	invitationEmail: string;
	declinedByUser?: {
		name?: string | null;
		email: string;
	} | null;
}) {
	const inviteeLabel =
		input.declinedByUser?.name?.trim() ||
		input.declinedByUser?.email?.split("@")[0] ||
		input.invitationEmail.split("@")[0] ||
		"Someone";

	const org = await db.query.organization.findFirst({
		where: eq(schema.organization.id, input.organizationId),
	});
	if (!org) return;

	const actorId = input.declinedByUser?.email
		? (
				await db.query.user.findFirst({
					where: eq(schema.user.email, input.declinedByUser.email.toLowerCase()),
					columns: { id: true },
				})
			)?.id
		: undefined;

	await recordOrganizationTeamEvent({
		organizationId: org.id,
		organizationName: org.name,
		event: "invitationDeclined",
		actorUserId: actorId ?? org.ownerId,
		actorLabel: inviteeLabel,
		invitationEmail: input.invitationEmail,
	});

	await notifyOwner(input.organizationId, async ({ ownerEmail, organizationName }) => {
		await sendInvitationDeclinedOwnerEmail({
			ownerEmail,
			organizationName,
			inviteeName: inviteeLabel,
			invitationEmail: input.invitationEmail,
		});
	});
}

export async function notifyOwnerMemberLeft(input: {
	organizationId: string;
	memberUserId: string;
	memberRole: string;
}) {
	const memberUser = await db.query.user.findFirst({
		where: eq(schema.user.id, input.memberUserId),
	});
	if (!memberUser) return;

	const org = await db.query.organization.findFirst({
		where: eq(schema.organization.id, input.organizationId),
	});
	if (!org) return;

	await recordOrganizationTeamEvent({
		organizationId: org.id,
		organizationName: org.name,
		event: "memberLeft",
		actorUserId: input.memberUserId,
		actorLabel: displayNameFromUser(memberUser),
		memberRole: input.memberRole,
	});

	await notifyOwner(input.organizationId, async ({ ownerEmail, organizationName }) => {
		await sendMemberLeftOwnerEmail({
			ownerEmail,
			organizationName,
			memberName: displayNameFromUser(memberUser),
			memberEmail: auditUserEmailLabel(memberUser),
			memberRole: input.memberRole,
		});
	});
}

export async function notifyNewOrganizationOwner(input: {
	organizationId: string;
	previousOwnerUserId: string;
	newOwnerUserId: string;
}) {
	const org = await db.query.organization.findFirst({
		where: eq(schema.organization.id, input.organizationId),
	});
	if (!org || org.ownerId !== input.newOwnerUserId) return;

	const [previousOwner, newOwner] = await Promise.all([
		db.query.user.findFirst({
			where: eq(schema.user.id, input.previousOwnerUserId),
		}),
		db.query.user.findFirst({
			where: eq(schema.user.id, input.newOwnerUserId),
		}),
	]);
	if (!newOwner) return;

	const actorLabel = previousOwner
		? displayNameFromUser(previousOwner)
		: "The previous owner";

	await recordOrganizationTeamEvent({
		organizationId: org.id,
		organizationName: org.name,
		event: "ownershipTransferred",
		actorUserId: input.previousOwnerUserId,
		actorLabel,
	});

	if (!isDeliverableUserEmail(newOwner.email)) return;

	await sendOrganizationOwnershipTransferredEmail({
		newOwnerEmail: newOwner.email,
		organizationName: org.name,
		previousOwnerName: actorLabel,
	}).catch((error) => {
		console.error("Failed to notify new organization owner:", error);
	});
}