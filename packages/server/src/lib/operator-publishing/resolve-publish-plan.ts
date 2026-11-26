import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db } from "../../db";
import { deployments } from "../../db/schema/deployment";
import {
	OPERATOR_WALLET_STATUS_ACTIVE,
} from "../../constants/operator-wallet";
import { operatorWallets } from "../../db/schema/operator-wallet";
import { resolveCustomerUserIdForApplication } from "../operator-wallet/customer-resolution";
import type { DewebPublishSnapshot } from "../../db/schema/deployment";
import { normalizeDewebPublishSnapshot } from "../deweb-publish/snapshot";

export type OperatorPublishPlan = {
	profile: "operator-testnet-1952";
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
	applicationId: string;
	deploymentId: string;
	queueId: string;
}): Promise<OperatorPublishPlan> {
	const customerUserId = await resolveCustomerUserIdForApplication(
		input.applicationId,
	);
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

	const snap = normalizeDewebPublishSnapshot(
		await findLatestDewebPublish(input.applicationId),
	);
	if (snap?.container) {
		const bindStatus = snap.tapeBinding?.bindingStatus;
		const bindRetry =
			snap.tapeUrlReady !== true &&
			(bindStatus === "binding_failed" || bindStatus === "skipped");
		return {
			profile: "operator-testnet-1952",
			containerPolicy: "reuse-existing",
			operatorWalletId: wallet.id,
			operatorAddress: wallet.operatorAddress,
			applicationId: input.applicationId,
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

	return {
		profile: "operator-testnet-1952",
		containerPolicy: "new-per-deployment",
		operatorWalletId: wallet.id,
		operatorAddress: wallet.operatorAddress,
		applicationId: input.applicationId,
		queueId: input.queueId,
		chainId: wallet.chainId,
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
}): Promise<OperatorPublishPlan> {
	return resolveOperatorPublishPlan(input);
}

async function findLatestDewebPublish(
	applicationId: string,
): Promise<DewebPublishSnapshot | null> {
	const row = await db.query.deployments.findFirst({
		where: and(
			eq(deployments.applicationId, applicationId),
			eq(deployments.status, "done"),
			isNotNull(deployments.dewebPublish),
		),
		orderBy: desc(deployments.finishedAt),
	});
	return row?.dewebPublish ?? null;
}