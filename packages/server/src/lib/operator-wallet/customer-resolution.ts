import { eq } from "drizzle-orm";
import { db } from "../../db";
import { applications } from "../../db/schema/application";
import { environments } from "../../db/schema/environment";
import { organization } from "../../db/schema/account";
import { projects } from "../../db/schema/project";
import { OperatorWalletSigningError } from "./signing-errors";

/** Personal / org project deploy unit — operator wallet is tied to project owner. */
export async function resolveCustomerUserIdForProject(
	projectId: string,
	database: typeof db = db,
): Promise<string> {
	const row = await database.query.projects.findFirst({
		where: eq(projects.projectId, projectId),
		columns: { ownerUserId: true },
	});
	if (!row?.ownerUserId) {
		throw new OperatorWalletSigningError("unknown project for operator signing");
	}
	return row.ownerUserId;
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
	if (!ownerId) {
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
		columns: { ownerUserId: true },
	});
	if (project?.ownerUserId) {
		return project.ownerUserId;
	}
	return resolveCustomerUserIdForApplication(deployUnitId, database);
}