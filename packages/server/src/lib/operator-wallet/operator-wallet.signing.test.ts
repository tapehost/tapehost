import { createHash } from "node:crypto";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { recoverTransactionAddress } from "viem";
import type { Hex } from "viem";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_PUBLISH } from "../../constants/operator-wallet";
import {
	assertSigningResponseSafe,
	OperatorWalletSigningService,
} from "./signing-service";
import {
	parseOperatorLegacyTransaction,
	parseOperatorPublishingTransaction,
	assertDestinationAllowedForOperation,
} from "./legacy-transaction";
import { OperatorWalletSigningUnauthorizedError } from "./signing-errors";
import { OperatorWalletUnsupportedChainError } from "./errors";

vi.mock("./publishing-job-auth", () => ({
	assertActivePublishingJobAuthorization: vi.fn(async (input: unknown) => input),
}));
vi.mock("./customer-resolution", () => ({
	resolveCustomerUserIdForDeployUnit: vi.fn(async () => "customer-a"),
}));
vi.mock("../tapekit-operator-delegation/load-deweb-context", () => ({
	loadDewebPublishingContextForApplication: vi.fn(async () => ({
		chainId: 1952,
		container: "0x00000000000000000000000000000000000000cc",
		processor: "0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355",
		tokenId: "6",
		siteRegistry: "0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6",
	})),
}));
vi.mock("../operator-publishing/publishing-authorization", () => ({
	assertOperatorPublishingAuthorized: vi.fn(async () => undefined),
}));

describe("operator legacy transaction parsing", () => {
	it("accepts publish tx to with non-checksummed mainnet opener pin", () => {
		const parsed = parseOperatorLegacyTransaction(
			{
				type: "legacy",
				chainId: 196,
				nonce: 2,
				to: "0x536add8f30f03b69f6fbF29d425A816A0dC50106",
				data: "0xbe3d2171",
				value: "80000000000000000",
				gas: "200000",
				gasPrice: "1000000000",
			},
			196,
		);
		expect(parsed.to).toBe(
			"0x536adD8F30f03b69f6fbF29d425A816A0dC50106",
		);
	});

	it("accepts eip1559 tx to with non-checksummed harness destination", () => {
		const parsed = parseOperatorPublishingTransaction(
			{
				type: "eip1559",
				chainId: 196,
				nonce: 3,
				to: "0x536add8f30f03b69f6fbF29d425A816A0dC50106",
				data: "0xbe3d2171",
				value: "0",
				gas: "200000",
				maxFeePerGas: "1000000000",
				maxPriorityFeePerGas: "1000000000",
			},
			196,
		);
		expect(parsed.to).toBe(
			"0x536adD8F30f03b69f6fbF29d425A816A0dC50106",
		);
	});

	it("rejects chain mismatch in payload", () => {
		expect(() =>
			parseOperatorLegacyTransaction(
				{
					type: "legacy",
					chainId: 1,
					nonce: 0,
					to: "0x0000000000000000000000000000000000000001",
					data: "0x",
					value: "0",
					gas: "21000",
					gasPrice: "1000000000",
				},
				1952,
			),
		).toThrow(/chainId mismatch/i);
	});
});

describe("operator signing service (unit)", () => {
	const destination = "0x00000000000000000000000000000000000000aa";
	const allowlist = new Set([destination.toLowerCase()]);

	const baseRequest = {
		queueId: "queue-1",
		deploymentId: "dep-1",
		applicationId: "app-1",
		operatorWalletId: "wallet-1",
		chainId: 1952,
		operationType: OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_PUBLISH,
		transaction: {
			type: "legacy" as const,
			chainId: 1952,
			nonce: 0,
			to: destination,
			data: "0x",
			value: "0",
			gas: "50000",
			gasPrice: "1000000000",
		},
	};

	beforeEach(() => {
		vi.clearAllMocks();
		process.env.TAPEHOST_OPERATOR_WALLET_MASTER_KEY = "d".repeat(64);
	});

	it("rejects unsupported chains before decryption", async () => {
		const svc = new OperatorWalletSigningService({ allowedDestinations: allowlist });
		await expect(
			svc.signAuthorizedPublishingTransaction({ ...baseRequest, chainId: 1 }),
		).rejects.toBeInstanceOf(OperatorWalletUnsupportedChainError);
	});

	it("rejects wallet/customer mismatch", async () => {
		const manager = {
			signLegacyTransactionForWallet: vi.fn(async () => ({
				signedTransaction: "0x00" as Hex,
				signerAddress: "0x0000000000000000000000000000000000000001",
			})),
		};
		const selectResult = [
			{
				id: "wallet-1",
				customerUserId: "customer-b",
				status: "active",
				chainId: 1952,
			},
		];
		const database = {
			select: () => ({
				from: () => ({
					where: () => ({
						limit: async () => selectResult,
					}),
				}),
			}),
			transaction: vi.fn(),
		};

		const svc = new OperatorWalletSigningService({
			manager: manager as never,
			database: database as never,
			allowedDestinations: allowlist,
		});

		await expect(
			svc.signAuthorizedPublishingTransaction(baseRequest),
		).rejects.toBeInstanceOf(OperatorWalletSigningUnauthorizedError);
		expect(manager.signLegacyTransactionForWallet).not.toHaveBeenCalled();
	});
});

describe("operator signing address recovery", () => {
	it("recovers the operator address from a signed legacy transaction", async () => {
		const privateKey = generatePrivateKey();
		const account = privateKeyToAccount(privateKey);
		const signed = await account.signTransaction({
			type: "legacy",
			chainId: 1952,
			nonce: 0,
			to: "0x00000000000000000000000000000000000000bb",
			data: "0x",
			value: 0n,
			gas: 21_000n,
			gasPrice: 1_000_000_000n,
		});
		const recovered = await recoverTransactionAddress({
			serializedTransaction: signed,
		});
		expect(recovered.toLowerCase()).toBe(account.address.toLowerCase());
		assertSigningResponseSafe({
			signedTransaction: signed,
			signerAddress: account.address,
		});
		const serialized = JSON.stringify({
			signedTransaction: signed,
			signerAddress: account.address,
		});
		expect(serialized).not.toMatch(/tapehost:opkey:v/);
		expect(
			serialized.includes(createHash("sha256").update(privateKey).digest("hex")),
		).toBe(false);
	});
});

describe("destination allowlist", () => {
	it("rejects unauthorized destinations", () => {
		expect(() =>
			assertDestinationAllowedForOperation(
				OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_PUBLISH,
				"0x00000000000000000000000000000000000000cc",
				new Set(["0x00000000000000000000000000000000000000aa"]),
			),
		).toThrow(/not authorized/i);
	});
});