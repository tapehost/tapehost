import { and, eq } from "drizzle-orm";
import { db } from "../db";
import { member, organization } from "../db/schema";

export type DefaultMembershipCandidate = {
	organizationId: string;
	organizationCreatedAt: Date;
	ownedByUser: boolean;
};

/** Deterministic pick for the next starred (default) organization. */
export function pickDefaultMembershipOrganizationId(
	candidates: DefaultMembershipCandidate[],
	leavingOrganizationId: string,
	preferOwnedOrganizations: boolean,
): string | null {
	const remaining = candidates.filter(
		(c) => c.organizationId !== leavingOrganizationId,
	);
	if (remaining.length === 0) return null;

	const sorted = [...remaining].sort((a, b) => {
		if (preferOwnedOrganizations && a.ownedByUser !== b.ownedByUser) {
			return a.ownedByUser ? -1 : 1;
		}
		const byTime =
			b.organizationCreatedAt.getTime() - a.organizationCreatedAt.getTime();
		if (byTime !== 0) return byTime;
		return a.organizationId.localeCompare(b.organizationId);
	});
	return sorted[0]?.organizationId ?? null;
}

async function setDefaultOrganizationForUser(
	userId: string,
	organizationId: string,
) {
	await db
		.update(member)
		.set({ isDefault: false })
		.where(eq(member.userId, userId));
	await db
		.update(member)
		.set({ isDefault: true })
		.where(
			and(
				eq(member.userId, userId),
				eq(member.organizationId, organizationId),
			),
		);
}

/**
 * When leaving or deleting an org, reassign member.isDefault before the row/org is removed.
 */
export async function reassignDefaultMembershipAfterLeave(
	userId: string,
	leavingOrganizationId: string,
	options: { isOrgOwnerLeave: boolean },
) {
	const leavingMembership = await db.query.member.findFirst({
		where: and(
			eq(member.userId, userId),
			eq(member.organizationId, leavingOrganizationId),
		),
	});
	if (!leavingMembership?.isDefault) return;

	const memberships = await db
		.select({
			organizationId: member.organizationId,
			organizationCreatedAt: organization.createdAt,
			ownerId: organization.ownerId,
		})
		.from(member)
		.innerJoin(organization, eq(member.organizationId, organization.id))
		.where(eq(member.userId, userId));

	const candidates: DefaultMembershipCandidate[] = memberships.map((row) => ({
		organizationId: row.organizationId,
		organizationCreatedAt: row.organizationCreatedAt,
		ownedByUser: row.ownerId === userId,
	}));

	const preferOwned = options.isOrgOwnerLeave;
	const ownerOnlyCandidates = options.isOrgOwnerLeave
		? candidates.filter((c) => c.ownedByUser)
		: candidates;

	const nextOrganizationId = pickDefaultMembershipOrganizationId(
		ownerOnlyCandidates,
		leavingOrganizationId,
		preferOwned,
	);
	if (!nextOrganizationId) return;

	await setDefaultOrganizationForUser(userId, nextOrganizationId);
}

export class OrganizationOwnershipTransferError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "OrganizationOwnershipTransferError";
	}
}

export async function transferOrganizationOwnership(
	organizationId: string,
	newOwnerUserId: string,
	previousOwnerUserId: string,
) {
	if (newOwnerUserId === previousOwnerUserId) {
		throw new OrganizationOwnershipTransferError(
			"Cannot transfer ownership to yourself",
		);
	}

	await db.transaction(async (tx) => {
		const successor = await tx.query.member.findFirst({
			where: and(
				eq(member.organizationId, organizationId),
				eq(member.userId, newOwnerUserId),
			),
		});
		if (!successor) {
			throw new OrganizationOwnershipTransferError(
				"Selected user is not a member of this organization",
			);
		}

		await tx
			.update(organization)
			.set({ ownerId: newOwnerUserId })
			.where(eq(organization.id, organizationId));

		await tx
			.update(member)
			.set({ role: "owner" })
			.where(eq(member.id, successor.id));
	});
}