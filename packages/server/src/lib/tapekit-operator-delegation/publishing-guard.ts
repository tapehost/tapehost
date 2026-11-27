import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { getAddress, type Hex, zeroAddress } from "viem";
import type * as schema from "../../db/schema";
import {
	OPERATOR_DELEGATION_STATE_ACTIVE,
	operatorContainerDelegations,
} from "../../db/schema/operator-container-delegation";
import { OperatorWalletSigningUnauthorizedError } from "../operator-wallet/signing-errors";
import { createTapekitPublicClient } from "./chain-client";
import {
	fetchLatestOperatorSetOnChain,
	isOperatorActiveOnChain,
	readNftHolder,
} from "./on-chain";
import { TapekitOperatorDelegationService } from "./service";

export type PublishingDelegationContext = {
	applicationId: string;
	container: Hex;
	chainId: number;
	siteRegistry: Hex;
	processor: Hex;
	tokenId: string;
	operatorAddress: Hex;
	customerUserId: string;
};

export async function assertTapekitOperatorDelegationForPublishing(
	database: PostgresJsDatabase<typeof schema>,
	context: PublishingDelegationContext,
): Promise<void> {
	const delegationService = new TapekitOperatorDelegationService({ database });
	await delegationService.reconcileForApplication(context.applicationId);

	const rows = await database
		.select()
		.from(operatorContainerDelegations)
		.where(eq(operatorContainerDelegations.applicationId, context.applicationId))
		.limit(1);

	const row = rows[0];
	if (!row) {
		throw new OperatorWalletSigningUnauthorizedError(
			"TapeKit operator delegation not recorded for this application",
		);
	}

	if (row.observedState !== OPERATOR_DELEGATION_STATE_ACTIVE) {
		throw new OperatorWalletSigningUnauthorizedError(
			`TapeKit operator delegation is ${row.observedState}; publishing blocked`,
		);
	}

	const now = Math.floor(Date.now() / 1000);
	if (row.expiresAt && row.expiresAt.getTime() / 1000 <= now) {
		throw new OperatorWalletSigningUnauthorizedError(
			"TapeKit operator delegation expired",
		);
	}

	if (
		row.operatorAddress.toLowerCase() !== context.operatorAddress.toLowerCase()
	) {
		throw new OperatorWalletSigningUnauthorizedError(
			"operator wallet does not match delegated TapeKit operator",
		);
	}

	if (row.containerAddress.toLowerCase() !== context.container.toLowerCase()) {
		throw new OperatorWalletSigningUnauthorizedError(
			"deployment container does not match delegated TapeKit container",
		);
	}

	const client = createTapekitPublicClient(context.chainId);
	const tokenId = BigInt(context.tokenId);
	const holder = await readNftHolder({
		client,
		processor: getAddress(context.processor),
		tokenId,
	});
	if (holder.toLowerCase() !== row.holderAddress.toLowerCase()) {
		throw new OperatorWalletSigningUnauthorizedError(
			"NFT holder changed; revoke Tapehost operator access before publishing",
		);
	}

	const latest = await fetchLatestOperatorSetOnChain({
		client,
		siteRegistry: getAddress(context.siteRegistry),
		container: getAddress(context.container),
	});
	if (
		!latest ||
		!isOperatorActiveOnChain({
			parsed: latest,
			expectedOperator: getAddress(context.operatorAddress),
			nowSeconds: now,
		})
	) {
		throw new OperatorWalletSigningUnauthorizedError(
			"on-chain TapeKit operator permission is missing, expired, or revoked",
		);
	}

	if (latest.operator === zeroAddress) {
		throw new OperatorWalletSigningUnauthorizedError(
			"on-chain TapeKit operator was revoked",
		);
	}
}