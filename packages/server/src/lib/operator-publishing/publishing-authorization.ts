import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { getAddress, type Hex } from "viem";
import type * as schema from "../../db/schema";
import { OPERATOR_WALLET_STATUS_ACTIVE } from "../../constants/operator-wallet";
import { operatorWallets } from "../../db/schema/operator-wallet";
import { OperatorWalletSigningUnauthorizedError } from "../operator-wallet/signing-errors";
import {
	loadDewebPublishingContextForApplication,
	loadDewebPublishingContextForProject,
} from "../tapekit-operator-delegation/load-deweb-context";
import { createTapekitPublicClient } from "../tapekit-operator-delegation/chain-client";
import { readNftHolder } from "../tapekit-operator-delegation/on-chain";

export async function assertOperatorPublishingAuthorized(input: {
	database: PostgresJsDatabase<typeof schema>;
	applicationId: string;
	operatorAddress: Hex;
	customerUserId: string;
}): Promise<void> {
	const walletRows = await input.database
		.select()
		.from(operatorWallets)
		.where(
			eq(operatorWallets.customerUserId, input.customerUserId),
		)
		.limit(1);
	const wallet = walletRows[0];
	if (!wallet || wallet.status !== OPERATOR_WALLET_STATUS_ACTIVE) {
		throw new OperatorWalletSigningUnauthorizedError(
			"active operator wallet required for publishing",
		);
	}
	if (
		getAddress(wallet.operatorAddress).toLowerCase() !==
		input.operatorAddress.toLowerCase()
	) {
		throw new OperatorWalletSigningUnauthorizedError(
			"operator wallet address mismatch",
		);
	}

	let context: Awaited<
		ReturnType<typeof loadDewebPublishingContextForApplication>
	>;
	try {
		context = await loadDewebPublishingContextForApplication(
			input.database,
			input.applicationId,
		);
	} catch {
		try {
			context = await loadDewebPublishingContextForProject(
				input.database,
				input.applicationId,
			);
		} catch {
			// First publish — no prior DeWEB snapshot; operator will mint/open as holder.
			return;
		}
	}

	const client = createTapekitPublicClient(context.chainId);
	const holder = await readNftHolder({
		client,
		processor: context.processor,
		tokenId: BigInt(context.tokenId),
	});
	if (
		getAddress(holder).toLowerCase() === input.operatorAddress.toLowerCase()
	) {
		return;
	}

	throw new OperatorWalletSigningUnauthorizedError(
		"operator is not the circuit NFT holder; complete legacy site migration before publishing",
	);
}