import { and, desc, eq, isNotNull, or, sql } from "drizzle-orm";
import { db } from "../../db";
import { deployments } from "../../db/schema/deployment";
import type { DewebPublishSnapshot } from "../../db/schema/deployment";
import {
	DEFAULT_DEPLOYMENT_NETWORK_PROFILE,
	type DeployableDeWebNetworkProfile,
} from "./network";
import { normalizeDeploymentNetworkProfile } from "./deployment-networks";
import { normalizeDewebPublishSnapshot } from "./snapshot";

function profileMatchSql(profile: string) {
	return or(
		sql`COALESCE(${deployments.dewebPublish}->>'networkProfile', ${deployments.dewebPublish}->>'profile') = ${profile}`,
		and(
			eq(deployments.targetNetworkProfile, profile),
			isNotNull(deployments.dewebPublish),
		),
	);
}

export async function findLatestDewebPublishForProjectNetwork(
	projectId: string,
	networkProfile?: DeployableDeWebNetworkProfile | string | null,
): Promise<DewebPublishSnapshot | null> {
	const profile = normalizeDeploymentNetworkProfile(
		networkProfile ?? DEFAULT_DEPLOYMENT_NETWORK_PROFILE,
	);
	const row = await db.query.deployments.findFirst({
		where: and(
			eq(deployments.projectId, projectId),
			eq(deployments.status, "done"),
			isNotNull(deployments.dewebPublish),
			profileMatchSql(profile),
		),
		orderBy: desc(deployments.finishedAt),
	});
	return normalizeDewebPublishSnapshot(row?.dewebPublish) ?? null;
}

export async function findLatestDewebPublishForNetwork(
	applicationId: string,
	networkProfile?: DeployableDeWebNetworkProfile | string | null,
): Promise<DewebPublishSnapshot | null> {
	const profile = normalizeDeploymentNetworkProfile(
		networkProfile ?? DEFAULT_DEPLOYMENT_NETWORK_PROFILE,
	);
	const row = await db.query.deployments.findFirst({
		where: and(
			eq(deployments.applicationId, applicationId),
			eq(deployments.status, "done"),
			isNotNull(deployments.dewebPublish),
			profileMatchSql(profile),
		),
		orderBy: desc(deployments.finishedAt),
	});
	return normalizeDewebPublishSnapshot(row?.dewebPublish) ?? null;
}

export async function findLatestDoneDeploymentForNetwork(
	applicationId: string,
	networkProfile: DeployableDeWebNetworkProfile | string,
) {
	const profile = normalizeDeploymentNetworkProfile(networkProfile);
	return db.query.deployments.findFirst({
		where: and(
			eq(deployments.applicationId, applicationId),
			eq(deployments.status, "done"),
			isNotNull(deployments.dewebPublish),
			profileMatchSql(profile),
		),
		orderBy: desc(deployments.finishedAt),
	});
}