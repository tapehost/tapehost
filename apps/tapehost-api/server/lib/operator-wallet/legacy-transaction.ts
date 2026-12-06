import { getAddress, isAddress, recoverTransactionAddress } from "viem";
import type { Hex } from "viem";
import { OperatorWalletSigningError } from "./signing-errors";

export type OperatorLegacyTransactionRequest = {
	type: "legacy";
	chainId: number;
	nonce: number;
	to: Hex;
	data: Hex;
	value: bigint;
	gas: bigint;
	gasPrice: bigint;
};

export type OperatorLegacyTransactionInput = {
	type: "legacy";
	chainId: number;
	nonce: number;
	to: string;
	data: string;
	value: string;
	gas: string;
	gasPrice: string;
};

export type OperatorEip1559TransactionRequest = {
	type: "eip1559";
	chainId: number;
	nonce: number;
	to: Hex;
	data: Hex;
	value: bigint;
	gas: bigint;
	maxFeePerGas: bigint;
	maxPriorityFeePerGas: bigint;
};

export type OperatorEip1559TransactionInput = {
	type: "eip1559";
	chainId: number;
	nonce: number;
	to: string;
	data: string;
	value: string;
	gas: string;
	maxFeePerGas: string;
	maxPriorityFeePerGas: string;
};

export type OperatorPublishingTransactionRequest =
	| OperatorLegacyTransactionRequest
	| OperatorEip1559TransactionRequest;

export type OperatorPublishingTransactionInput =
	| OperatorLegacyTransactionInput
	| OperatorEip1559TransactionInput;

function parsePublishingTransactionTo(to: string): Hex {
	if (!isAddress(to, { strict: false })) {
		throw new OperatorWalletSigningError("invalid transaction destination");
	}
	return getAddress(to);
}

function parsePositiveBigInt(name: string, raw: string): bigint {
	try {
		const value = BigInt(raw);
		if (value < 0n) {
			throw new Error("negative");
		}
		return value;
	} catch {
		throw new OperatorWalletSigningError(`invalid ${name}`);
	}
}

export function parseOperatorLegacyTransaction(
	input: OperatorLegacyTransactionInput,
	expectedChainId: number,
): OperatorLegacyTransactionRequest {
	if (input.type !== "legacy") {
		throw new OperatorWalletSigningError("only legacy transactions are supported");
	}
	if (!Number.isInteger(input.chainId) || input.chainId !== expectedChainId) {
		throw new OperatorWalletSigningError("transaction chainId mismatch");
	}
	if (!Number.isInteger(input.nonce) || input.nonce < 0) {
		throw new OperatorWalletSigningError("invalid transaction nonce");
	}
	const to = parsePublishingTransactionTo(input.to);
	if (!input.data.startsWith("0x")) {
		throw new OperatorWalletSigningError("invalid transaction data");
	}
	if (!/^0x[0-9a-fA-F]*$/.test(input.data)) {
		throw new OperatorWalletSigningError("invalid transaction data encoding");
	}

	return {
		type: "legacy",
		chainId: input.chainId,
		nonce: input.nonce,
		to,
		data: input.data as Hex,
		value: parsePositiveBigInt("transaction value", input.value),
		gas: parsePositiveBigInt("transaction gas", input.gas),
		gasPrice: parsePositiveBigInt("transaction gasPrice", input.gasPrice),
	};
}

export function parseOperatorEip1559Transaction(
	input: OperatorEip1559TransactionInput,
	expectedChainId: number,
): OperatorEip1559TransactionRequest {
	if (input.type !== "eip1559") {
		throw new OperatorWalletSigningError("expected eip1559 transaction");
	}
	if (!Number.isInteger(input.chainId) || input.chainId !== expectedChainId) {
		throw new OperatorWalletSigningError("transaction chainId mismatch");
	}
	if (!Number.isInteger(input.nonce) || input.nonce < 0) {
		throw new OperatorWalletSigningError("invalid transaction nonce");
	}
	const to = parsePublishingTransactionTo(input.to);
	if (!input.data.startsWith("0x") || !/^0x[0-9a-fA-F]*$/.test(input.data)) {
		throw new OperatorWalletSigningError("invalid transaction data encoding");
	}
	return {
		type: "eip1559",
		chainId: input.chainId,
		nonce: input.nonce,
		to,
		data: input.data as Hex,
		value: parsePositiveBigInt("transaction value", input.value),
		gas: parsePositiveBigInt("transaction gas", input.gas),
		maxFeePerGas: parsePositiveBigInt(
			"transaction maxFeePerGas",
			input.maxFeePerGas,
		),
		maxPriorityFeePerGas: parsePositiveBigInt(
			"transaction maxPriorityFeePerGas",
			input.maxPriorityFeePerGas,
		),
	};
}

export function parseOperatorPublishingTransaction(
	input: OperatorPublishingTransactionInput,
	expectedChainId: number,
): OperatorPublishingTransactionRequest {
	if (input.type === "eip1559") {
		return parseOperatorEip1559Transaction(input, expectedChainId);
	}
	return parseOperatorLegacyTransaction(input, expectedChainId);
}

export function publishingTransactionDestination(
	tx: OperatorPublishingTransactionRequest,
): Hex {
	return tx.to;
}

export function assertDestinationAllowedForOperation(
	operationType: string,
	to: Hex,
	allowedDestinations: ReadonlySet<string>,
): void {
	if (allowedDestinations.size === 0) {
		throw new OperatorWalletSigningError(
			"operator signing destination allowlist is not configured",
		);
	}
	const normalized = to.toLowerCase();
	if (!allowedDestinations.has(normalized)) {
		throw new OperatorWalletSigningError(
			"transaction destination is not authorized for this operation",
		);
	}
}

export async function verifySignedPublishingTransaction(
	signedTransaction: Hex,
	expectedSigner: Hex,
): Promise<void> {
	const recovered = await recoverTransactionAddress({
		serializedTransaction: signedTransaction,
	});
	if (recovered.toLowerCase() !== expectedSigner.toLowerCase()) {
		throw new OperatorWalletSigningError("signed transaction signer mismatch");
	}
}

/** @deprecated Use verifySignedPublishingTransaction */
export async function verifySignedLegacyTransaction(
	signedTransaction: Hex,
	expectedSigner: Hex,
	expectedChainId: number,
): Promise<void> {
	void expectedChainId;
	await verifySignedPublishingTransaction(signedTransaction, expectedSigner);
}