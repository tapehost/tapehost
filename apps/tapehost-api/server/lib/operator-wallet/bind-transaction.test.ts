import { describe, expect, it } from "vitest";
import { encodeFunctionData, getAddress } from "viem";
import { assertDewebTestnetBindTransaction } from "../../../../../packages/server/src/lib/operator-wallet/bind-transaction";
import {
	BIND_FUNCTION_SELECTOR,
	OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_BIND,
	OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_PUBLISH,
} from "../../../../../packages/server/src/constants/operator-wallet";

const binding = getAddress("0x5555555555555555555555555555555555555555");
const container = getAddress("0x6666666666666666666666666666666666666666");
const operator = getAddress("0x7777777777777777777777777777777777777777");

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

const bindCalldata = encodeFunctionData({
	abi: bindAbi,
	functionName: "bind",
	args: ["42.2.0.tape", container, 1n],
});

const baseIntent = {
	tapeName: "42.2.0.tape",
	container,
	tokenId: "42",
	cpuIndex: 0,
	months: 1,
	domainBinding: binding,
	expectedValueWei: "100000000000000",
	processor: getAddress("0x8888888888888888888888888888888888888888"),
	operatorAddress: operator,
};

describe("assertDewebTestnetBindTransaction", () => {
	const allowlist = new Set([binding.toLowerCase()]);

	it("rejects bind without intent", () => {
		expect(() =>
			assertDewebTestnetBindTransaction({
				operationType: OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_BIND,
				transaction: {
					type: "legacy",
					chainId: 1952,
					nonce: 0,
					to: binding,
					data: bindCalldata,
					value: 100_000_000_000_000n,
					gas: 200_000n,
					gasPrice: 1_000_000_000n,
				},
				bindIntent: undefined,
				allowedDestinations: allowlist,
			}),
		).toThrow(/bindIntent/);
	});

	it("rejects bindIntent on publish operation", () => {
		expect(() =>
			assertDewebTestnetBindTransaction({
				operationType: OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_PUBLISH,
				transaction: {
					type: "legacy",
					chainId: 1952,
					nonce: 0,
					to: binding,
					data: "0x",
					value: 0n,
					gas: 50_000n,
					gasPrice: 1_000_000_000n,
				},
				bindIntent: baseIntent,
				allowedDestinations: allowlist,
			}),
		).toThrow(/not allowed for deweb_testnet_publish/);
	});

	it("accepts matching bind calldata, value, and signer", () => {
		expect(() =>
			assertDewebTestnetBindTransaction({
				operationType: OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_BIND,
				transaction: {
					type: "legacy",
					chainId: 1952,
					nonce: 0,
					to: binding,
					data: bindCalldata,
					value: 100_000_000_000_000n,
					gas: 200_000n,
					gasPrice: 1_000_000_000n,
				},
				bindIntent: baseIntent,
				allowedDestinations: allowlist,
				signerAddress: operator,
			}),
		).not.toThrow();
		expect(bindCalldata.startsWith(BIND_FUNCTION_SELECTOR)).toBe(true);
	});

	it("rejects wrong destination", () => {
		expect(() =>
			assertDewebTestnetBindTransaction({
				operationType: OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_BIND,
				transaction: {
					type: "legacy",
					chainId: 1952,
					nonce: 0,
					to: getAddress("0x9999999999999999999999999999999999999999"),
					data: bindCalldata,
					value: 100_000_000_000_000n,
					gas: 200_000n,
					gasPrice: 1_000_000_000n,
				},
				bindIntent: baseIntent,
				allowedDestinations: allowlist,
				signerAddress: operator,
			}),
		).toThrow(/destination mismatch|allowlist/);
	});

	it("rejects value mismatch", () => {
		expect(() =>
			assertDewebTestnetBindTransaction({
				operationType: OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_BIND,
				transaction: {
					type: "legacy",
					chainId: 1952,
					nonce: 0,
					to: binding,
					data: bindCalldata,
					value: 1n,
					gas: 200_000n,
					gasPrice: 1_000_000_000n,
				},
				bindIntent: baseIntent,
				allowedDestinations: allowlist,
				signerAddress: operator,
			}),
		).toThrow(/value mismatch/);
	});

	it("rejects operator wallet mismatch", () => {
		expect(() =>
			assertDewebTestnetBindTransaction({
				operationType: OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_BIND,
				transaction: {
					type: "legacy",
					chainId: 1952,
					nonce: 0,
					to: binding,
					data: bindCalldata,
					value: 100_000_000_000_000n,
					gas: 200_000n,
					gasPrice: 1_000_000_000n,
				},
				bindIntent: baseIntent,
				allowedDestinations: allowlist,
				signerAddress: getAddress("0x0000000000000000000000000000000000000001"),
			}),
		).toThrow(/operator wallet mismatch/);
	});
});