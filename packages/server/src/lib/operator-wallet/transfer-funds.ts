import { getAddress, isAddress, type Hex } from "viem";
import {
	isOperatorWalletChainAllowed,
	OPERATOR_WALLET_LIFECYCLE_FUNDS_TRANSFERRED,
} from "../../constants/operator-wallet";
import { db } from "../../db";
import { normalizeDeploymentNetworkProfile } from "../deweb-publish/deployment-networks";
import { NETWORK_PROFILE_CHAIN_ID } from "../deweb-publish/network";
import { createTapekitPublicClientForProfile } from "../tapekit-operator-delegation/chain-client";
import { OperatorWalletTransferError } from "./errors";
import { recordOperatorWalletLifecycleEvent } from "./lifecycle-events";
import type { OperatorWalletManager } from "./manager";
import { OperatorWalletManager as DefaultOperatorWalletManager } from "./manager";
import type { OperatorWalletPublicMetadata } from "./public-metadata";

const NATIVE_TRANSFER_GAS_UNITS = 21_000n;

export type TransferOperatorFundsInput = {
	customerUserId: string;
	actorUserId: string;
	wallet: OperatorWalletPublicMetadata;
	to: string;
	amountWei: bigint;
	networkProfile?: string | null;
	manager?: OperatorWalletManager;
};

export type TransferOperatorFundsResult = {
	transactionHash: Hex;
	from: Hex;
	to: Hex;
	amountWei: string;
	chainId: number;
	networkProfile: string;
};

export async function transferOperatorFunds(
	input: TransferOperatorFundsInput,
): Promise<TransferOperatorFundsResult> {
	if (input.amountWei <= 0n) {
		throw new OperatorWalletTransferError("transfer amount must be greater than zero");
	}
	if (!isAddress(input.to)) {
		throw new OperatorWalletTransferError("invalid recipient address");
	}

	const networkProfile = normalizeDeploymentNetworkProfile(input.networkProfile);
	const chainId =
		NETWORK_PROFILE_CHAIN_ID[networkProfile] ?? input.wallet.chainId;

	if (!isOperatorWalletChainAllowed(chainId)) {
		throw new OperatorWalletTransferError(`chain ${chainId} is not supported`);
	}

	const recipient = getAddress(input.to);
	const operatorAddress = getAddress(input.wallet.operatorAddress);
	if (recipient.toLowerCase() === operatorAddress.toLowerCase()) {
		throw new OperatorWalletTransferError(
			"recipient must differ from the operator wallet address",
		);
	}

	const client = createTapekitPublicClientForProfile(networkProfile, chainId);
	const [balanceWei, nonce, gasPrice] = await Promise.all([
		client.getBalance({ address: operatorAddress }),
		client.getTransactionCount({ address: operatorAddress }),
		client.getGasPrice(),
	]);

	const gasCostWei = NATIVE_TRANSFER_GAS_UNITS * gasPrice;
	const totalCostWei = input.amountWei + gasCostWei;
	if (balanceWei < totalCostWei) {
		throw new OperatorWalletTransferError(
			"operator balance is insufficient for this transfer and network fee",
		);
	}

	const manager = input.manager ?? new DefaultOperatorWalletManager();
	const { signedTransaction, signerAddress } =
		await manager.signPublishingTransactionForWallet(
			input.customerUserId,
			input.wallet.id,
			{
				type: "legacy",
				chainId,
				nonce,
				to: recipient,
				data: "0x",
				value: input.amountWei,
				gas: NATIVE_TRANSFER_GAS_UNITS,
				gasPrice,
			},
		);

	const transactionHash = await client.sendRawTransaction({
		serializedTransaction: signedTransaction,
	});

	await recordOperatorWalletLifecycleEvent(db, {
		operatorWalletId: input.wallet.id,
		customerUserId: input.customerUserId,
		eventType: OPERATOR_WALLET_LIFECYCLE_FUNDS_TRANSFERRED,
		actorUserId: input.actorUserId,
		detail: JSON.stringify({
			to: recipient,
			amountWei: input.amountWei.toString(),
			chainId,
			networkProfile,
			transactionHash,
		}),
	});

	return {
		transactionHash,
		from: signerAddress,
		to: recipient,
		amountWei: input.amountWei.toString(),
		chainId,
		networkProfile,
	};
}