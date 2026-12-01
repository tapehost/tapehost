import { and, eq } from "drizzle-orm";
import { db } from "../../db";
import { applications } from "../../db/schema/application";
import { organization } from "../../db/schema/account";
import { environments } from "../../db/schema/environment";
import { member } from "../../db/schema/account";
import { projects } from "../../db/schema/project";
import { OperatorWalletSigningError } from "./signing-errors";

/** Active org custodial customer (organization owner). */
export async function resolveCustomerUserIdForOrganization(
	organizationId: string,
	database: typeof db = db,
): Promise<string> {
	const org = await database.query.organization.findFirst({
		where: eq(organization.id, organizationId),
		columns: { ownerId: true },
	});
	if (org?.ownerId?.trim()) {
		return org.ownerId;
	}
	const orgOwnerMember = await database.query.member.findFirst({
		where: and(
			eq(member.organizationId, organizationId),
			eq(member.role, "owner"),
		),
		columns: { userId: true },
	});
	if (orgOwnerMember?.userId?.trim()) {
		return orgOwnerMember.userId;
	}
	throw new OperatorWalletSigningError(
		"unknown organization for operator signing",
	);
}

/** Personal / org project deploy unit — operator wallet is tied to project owner. */
export async function resolveCustomerUserIdForProject(
	projectId: string,
	database: typeof db = db,
): Promise<string> {
	const row = await database.query.projects.findFirst({
		where: eq(projects.projectId, projectId),
		columns: { ownerUserId: true, organizationId: true },
	});
	if (!row) {
		throw new OperatorWalletSigningError("unknown project for operator signing");
	}
	const ownerUserId = row.ownerUserId?.trim();
	if (ownerUserId) {
		return ownerUserId;
	}
	if (row.organizationId) {
		const org = await database.query.organization.findFirst({
			where: eq(organization.id, row.organizationId),
			columns: { ownerId: true },
		});
		if (org?.ownerId?.trim()) {
			return org.ownerId;
		}
		const orgOwnerMember = await database.query.member.findFirst({
			where: and(
				eq(member.organizationId, row.organizationId),
				eq(member.role, "owner"),
			),
			columns: { userId: true },
		});
		if (orgOwnerMember?.userId?.trim()) {
			return orgOwnerMember.userId;
		}
	}
	throw new OperatorWalletSigningError("unknown project for operator signing");
}

/** V1: organization owner is the custodial customer for legacy application deploys. */
export async function resolveCustomerUserIdForApplication(
	applicationId: string,
	database: typeof db = db,
): Promise<string> {
	const rows = await database
		.select({
			ownerUserId: projects.ownerUserId,
			orgOwnerId: organization.ownerId,
		})
		.from(applications)
		.innerJoin(environments, eq(applications.environmentId, environments.environmentId))
		.innerJoin(projects, eq(environments.projectId, projects.projectId))
		.leftJoin(organization, eq(projects.organizationId, organization.id))
		.where(eq(applications.applicationId, applicationId))
		.limit(1);

	const row = rows[0];
	const ownerId = row?.orgOwnerId ?? row?.ownerUserId;
	if (!ownerId?.trim()) {
		throw new OperatorWalletSigningError("unknown application for operator signing");
	}
	return ownerId;
}

/** Signing and gas preflight pass a deploy unit id (project or legacy application). */
export async function resolveCustomerUserIdForDeployUnit(
	deployUnitId: string,
	database: typeof db = db,
): Promise<string> {
	const project = await database.query.projects.findFirst({
		where: eq(projects.projectId, deployUnitId),
		columns: { projectId: true },
	});
	if (project) {
		return resolveCustomerUserIdForProject(deployUnitId, database);
	}
	return resolveCustomerUserIdForApplication(deployUnitId, database);
}