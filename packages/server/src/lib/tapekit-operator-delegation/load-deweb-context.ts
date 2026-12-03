import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { getAddress, type Hex } from "viem";
import type * as schema from "../../db/schema";
import { deployments } from "../../db/schema/deployment";
import {
	assertChainMatchesNetwork,
	isPublicXLayerTestnetProfile,
	resolveDeWebNetworkProfile,
} from "../deweb-publish/network";
import { normalizeDewebPublishSnapshot } from "../deweb-publish/snapshot";
import { TapekitOperatorDelegationError } from "./errors";

export type DewebPublishingContext = {
	networkProfile: string | null;
	chainId: number;
	container: Hex;
	processor: Hex;
	tokenId: string;
	siteRegistry: Hex;
};

export async function loadDewebPublishingContextForApplication(
	database: PostgresJsDatabase<typeof schema>,
	applicationId: string,
): Promise<DewebPublishingContext> {
	const row = await database.query.deployments.findFirst({
		where: and(
			eq(deployments.applicationId, applicationId),
			eq(deployments.status, "done"),
			isNotNull(deployments.dewebPublish),
		),
		orderBy: desc(deployments.finishedAt),
	});
	const snap = normalizeDewebPublishSnapshot(row?.dewebPublish);
	if (!snap?.container) {
		throw new TapekitOperatorDelegationError(
			"no completed DeWEB deployment for TapeKit publishing",
		);
	}
	const networkProfile = resolveDeWebNetworkProfile(snap);
	if (!isPublicXLayerTestnetProfile(networkProfile)) {
		throw new TapekitOperatorDelegationError(
			"DeWEB publishing context is not public X Layer testnet",
		);
	}
	if (networkProfile) {
		assertChainMatchesNetwork({
			networkProfile,
			chainId: snap.chainId,
		});
	}
	return {
		networkProfile,
		chainId: snap.chainId,
		container: getAddress(snap.container),
		processor: getAddress(snap.processor),
		tokenId: snap.tokenId,
		siteRegistry: getAddress(snap.siteRegistry),
	};
}

export async function loadDewebPublishingContextForProject(
	database: PostgresJsDatabase<typeof schema>,
	projectId: string,
): Promise<DewebPublishingContext> {
	const row = await database.query.deployments.findFirst({
		where: and(
			eq(deployments.projectId, projectId),
			eq(deployments.status, "done"),
			isNotNull(deployments.dewebPublish),
		),
		orderBy: desc(deployments.finishedAt),
	});
	const snap = normalizeDewebPublishSnapshot(row?.dewebPublish);
	if (!snap?.container) {
		throw new TapekitOperatorDelegationError(
			"no completed DeWEB deployment for TapeKit publishing",
		);
	}
	const networkProfile = resolveDeWebNetworkProfile(snap);
	if (!isPublicXLayerTestnetProfile(networkProfile)) {
		throw new TapekitOperatorDelegationError(
			"DeWEB publishing context is not public X Layer testnet",
		);
	}
	if (networkProfile) {
		assertChainMatchesNetwork({
			networkProfile,
			chainId: snap.chainId,
		});
	}
	return {
		networkProfile,
		chainId: snap.chainId,
		container: getAddress(snap.container),
		processor: getAddress(snap.processor),
		tokenId: snap.tokenId,
		siteRegistry: getAddress(snap.siteRegistry),
	};
}