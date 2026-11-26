import { decodeFunctionData, getAddress, type Hex, isAddress, keccak256, toBytes } from "viem";
import {
	BIND_FUNCTION_SELECTOR,
	OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_BIND,
	OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_PUBLISH,
} from "../../constants/operator-wallet";
import type { OperatorPublishingTransactionRequest } from "./legacy-transaction";
import { OperatorWalletSigningError } from "./signing-errors";

export type DewebTestnetBindIntent = {
	tapeName: string;
	container: Hex;
	tokenId: string;
	cpuIndex: number;
	months: number;
	domainBinding: Hex;
	expectedValueWei: string;
	processor: Hex;
	operatorAddress: Hex;
};

const bindAbi = [
	{
		type: "function",
		name: "bind",
		inputs: [
			{ name: "name", type: "string" },
			{ name: "container", type: "address" },
			{ name: "months", type: "uint256" },
		],
		outputs: [],
		stateMutability: "payable",
	},
] as const;

const canonicalTapeNameRe =
	/^[0-9]+\.2\.[0-9]+\.tape$/;

export function assertDewebTestnetBindTransaction(input: {
	operationType: string;
	transaction: OperatorPublishingTransactionRequest;
	bindIntent: DewebTestnetBindIntent | undefined;
	allowedDestinations: ReadonlySet<string>;
	signerAddress?: Hex;
}): void {
	if (input.operationType === OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_PUBLISH) {
		if (input.bindIntent) {
			throw new OperatorWalletSigningError(
				"bindIntent is not allowed for deweb_testnet_publish",
			);
		}
		return;
	}
	if (input.operationType !== OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_BIND) {
		return;
	}
	if (!input.bindIntent) {
		throw new OperatorWalletSigningError(
			"bindIntent is required for deweb_testnet_bind",
		);
	}
	const intent = input.bindIntent;
	if (input.signerAddress) {
		if (
			getAddress(input.signerAddress).toLowerCase() !==
			getAddress(intent.operatorAddress).toLowerCase()
		) {
			throw new OperatorWalletSigningError("bind operator wallet mismatch");
		}
	}
	const to = getAddress(input.transaction.to).toLowerCase();
	const binding = getAddress(intent.domainBinding).toLowerCase();
	if (to !== binding) {
		throw new OperatorWalletSigningError("bind tx destination mismatch");
	}
	if (!input.allowedDestinations.has(binding)) {
		throw new OperatorWalletSigningError(
			"domainBinding is not in signing allowlist",
		);
	}
	if (intent.tapeName !== intent.tapeName.toLowerCase()) {
		throw new OperatorWalletSigningError("tape name must be lowercase");
	}
	if (!canonicalTapeNameRe.test(intent.tapeName)) {
		throw new OperatorWalletSigningError("tape name is not canonical for X Layer testnet");
	}
	if (!isAddress(intent.container)) {
		throw new OperatorWalletSigningError("invalid bind container");
	}
	if (!Number.isInteger(intent.months) || intent.months < 1 || intent.months > 120) {
		throw new OperatorWalletSigningError("invalid bind months");
	}
	let expectedValue: bigint;
	try {
		expectedValue = BigInt(intent.expectedValueWei);
	} catch {
		throw new OperatorWalletSigningError("invalid expected bind value");
	}
	if (input.transaction.value !== expectedValue) {
		throw new OperatorWalletSigningError("bind transaction value mismatch");
	}

	const data = input.transaction.data;
	if (!data.startsWith(BIND_FUNCTION_SELECTOR)) {
		throw new OperatorWalletSigningError("bind selector mismatch");
	}
	const decoded = decodeFunctionData({ abi: bindAbi, data });
	if (decoded.functionName !== "bind") {
		throw new OperatorWalletSigningError("bind calldata decode failed");
	}
	const [name, container, months] = decoded.args;
	if (name !== intent.tapeName) {
		throw new OperatorWalletSigningError("bind name mismatch");
	}
	if (getAddress(container).toLowerCase() !== getAddress(intent.container).toLowerCase()) {
		throw new OperatorWalletSigningError("bind container mismatch");
	}
	if (BigInt(months) !== BigInt(intent.months)) {
		throw new OperatorWalletSigningError("bind months mismatch");
	}
}

export function tapeNameHash(name: string): Hex {
	return keccak256(toBytes(name));
}