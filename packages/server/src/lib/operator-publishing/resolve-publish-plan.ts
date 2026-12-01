import { eq, and } from "drizzle-orm";
import { db } from "../../db";
import {
	OPERATOR_WALLET_STATUS_ACTIVE,
} from "../../constants/operator-wallet";
import { operatorWallets } from "../../db/schema/operator-wallet";
import {
	resolveCustomerUserIdForApplication,
	resolveCustomerUserIdForProject,
} from "../operator-wallet/customer-resolution";
import { findLatestDewebPublishForProjectNetwork } from "../deweb-publish/find-latest-publish";
import type { DeployableDeWebNetworkProfile } from "../deweb-publish/network";
import { NETWORK_PROFILE_CHAIN_ID } from "../deweb-publish/network";
import { normalizeDeploymentNetworkProfile } from "../deweb-publish/deployment-networks";
import { findLatestDewebPublishForNetwork } from "../deweb-publish/find-latest-publish";

export type OperatorPublishPlan = {
	profile: DeployableDeWebNetworkProfile;
	containerPolicy: "new-per-deployment" | "reuse-existing";
	operatorWalletId: string;
	operatorAddress: string;
	applicationId: string;
	queueId: string;
	chainId: number;
	idempotencyKey: string;
	container?: string;
	processor?: string;
	tokenId?: string;
	siteRegistry?: string;
	opener?: string;
	tapeBindOnly?: boolean;
};

export async function resolveOperatorPublishPlan(input: {
	applicationId?: string;
	projectId?: string;
	deploymentId: string;
	queueId: string;
	networkProfile?: DeployableDeWebNetworkProfile | string | null;
}): Promise<OperatorPublishPlan> {
	const deployUnitId = input.projectId ?? input.applicationId;
	if (!deployUnitId) {
		throw new Error("resolveOperatorPublishPlan requires projectId or applicationId");
	}
	const profile = normalizeDeploymentNetworkProfile(input.networkProfile);

	const customerUserId = input.projectId
		? await resolveCustomerUserIdForProject(input.projectId)
		: await resolveCustomerUserIdForApplication(input.applicationId!);
	const walletRows = await db
		.select()
		.from(operatorWallets)
		.where(
			and(
				eq(operatorWallets.customerUserId, customerUserId),
				eq(operatorWallets.status, OPERATOR_WALLET_STATUS_ACTIVE),
			),
		)
		.limit(1);
	const wallet = walletRows[0];
	if (!wallet) {
		throw new Error(
			"customer operator wallet is missing; sign in again to provision automatically",
		);
	}

	const snap = input.projectId
		? await findLatestDewebPublishForProjectNetwork(input.projectId, profile)
		: await findLatestDewebPublishForNetwork(input.applicationId!, profile);
	if (snap?.container) {
		const bindStatus = snap.tapeBinding?.bindingStatus;
		const bindRetry =
			snap.tapeUrlReady !== true &&
			(bindStatus === "binding_failed" || bindStatus === "skipped");
		return {
			profile,
			containerPolicy: "reuse-existing",
			operatorWalletId: wallet.id,
			operatorAddress: wallet.operatorAddress,
			applicationId: deployUnitId,
			queueId: input.queueId,
			container: snap.container,
			processor: snap.processor,
			tokenId: snap.tokenId,
			siteRegistry: snap.siteRegistry,
			opener: snap.opener,
			chainId: snap.chainId,
			idempotencyKey: `${input.queueId}:${input.deploymentId}`,
			tapeBindOnly: bindRetry,
		};
	}

	const profileChainId = NETWORK_PROFILE_CHAIN_ID[profile];
	return {
		profile,
		containerPolicy: "new-per-deployment",
		operatorWalletId: wallet.id,
		operatorAddress: wallet.operatorAddress,
		applicationId: deployUnitId,
		queueId: input.queueId,
		chainId: profileChainId ?? wallet.chainId,
		idempotencyKey: `${input.queueId}:${input.deploymentId}`,
	};
}

/** @deprecated Use resolveOperatorPublishPlan */
export type OperatorDelegatedPublishPlan = OperatorPublishPlan;

/** @deprecated Use resolveOperatorPublishPlan */
export async function resolveOperatorDelegatedPublishPlan(input: {
	applicationId: string;
	deploymentId: string;
	queueId: string;
	networkProfile?: DeployableDeWebNetworkProfile | string | null;
}): Promise<OperatorPublishPlan> {
	return resolveOperatorPublishPlan(input);
}