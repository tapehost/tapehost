import { eq } from "drizzle-orm";
import { db } from "../../db";
import { applications } from "../../db/schema/application";
import { environments } from "../../db/schema/environment";
import { organization } from "../../db/schema/account";
import { projects } from "../../db/schema/project";
import { OperatorWalletSigningError } from "./signing-errors";

/** V1: organization owner is the custodial customer for operator EOAs. */
export async function resolveCustomerUserIdForApplication(
	applicationId: string,
	database: typeof db = db,
): Promise<string> {
	const rows = await database
		.select({ ownerId: organization.ownerId })
		.from(applications)
		.innerJoin(environments, eq(applications.environmentId, environments.environmentId))
		.innerJoin(projects, eq(environments.projectId, projects.projectId))
		.innerJoin(organization, eq(projects.organizationId, organization.id))
		.where(eq(applications.applicationId, applicationId))
		.limit(1);

	const ownerId = rows[0]?.ownerId;
	if (!ownerId) {
		throw new OperatorWalletSigningError("unknown application for operator signing");
	}
	return ownerId;
}