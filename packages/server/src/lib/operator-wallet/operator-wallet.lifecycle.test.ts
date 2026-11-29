import { describe, expect, it } from "vitest";
import {
	isOperatorWalletChainAllowed,
	operatorWalletAcceptsSigningChainId,
	OPERATOR_WALLET_FORBIDDEN_CHAIN_IDS,
	parseOperatorWalletChainIds,
	resolveDefaultOperatorWalletChainId,
} from "../../constants/operator-wallet";
import { OperatorWalletCustomerService } from "./customer-service";
import {
	OperatorWalletUnsupportedChainError,
} from "./errors";
import {
	assertOperatorWalletResponseIsPublicSafe,
	toOperatorWalletPublicMetadata,
} from "./public-metadata";

describe("operator wallet chain policy", () => {
	it("defaults to X Layer testnet chain ID", () => {
		delete process.env.TAPEHOST_OPERATOR_WALLET_CHAIN_IDS;
		expect(resolveDefaultOperatorWalletChainId()).toBe(1952);
		expect(parseOperatorWalletChainIds()).toEqual([1952]);
	});

	it("rejects Ethereum mainnet", () => {
		for (const id of OPERATOR_WALLET_FORBIDDEN_CHAIN_IDS) {
			expect(isOperatorWalletChainAllowed(id)).toBe(false);
		}
	});

	it("rejects unsupported chain IDs", () => {
		expect(isOperatorWalletChainAllowed(999_999)).toBe(false);
	});

	it("allows signing on another allowed deployment chain", () => {
		process.env.TAPEHOST_OPERATOR_WALLET_CHAIN_IDS = "1952,196";
		expect(operatorWalletAcceptsSigningChainId(1952, 196)).toBe(true);
		expect(operatorWalletAcceptsSigningChainId(196, 1952)).toBe(true);
		expect(operatorWalletAcceptsSigningChainId(1952, 999_999)).toBe(false);
		delete process.env.TAPEHOST_OPERATOR_WALLET_CHAIN_IDS;
	});
});

describe("operator wallet public metadata", () => {
	it("exposes only safe fields", () => {
		const row = {
			id: "wallet-1",
			customerUserId: "user-1",
			operatorAddress: "0x0000000000000000000000000000000000000001",
			encryptedPrivateKey: "tapehost:opkey:v1:opaque",
			encryptionProvider: "local-aes-256-gcm",
			encryptionKeyId: "local:v1:abc",
			encryptionFormatVersion: 1,
			chainId: 1952,
			status: "active",
			createdAt: new Date("2026-01-01T00:00:00.000Z"),
			updatedAt: new Date("2026-01-01T00:00:00.000Z"),
		};
		const publicMeta = toOperatorWalletPublicMetadata(row);
		expect(publicMeta).toEqual({
			id: "wallet-1",
			operatorAddress: row.operatorAddress,
			chainId: 1952,
			status: "active",
			createdAt: row.createdAt,
		});
		assertOperatorWalletResponseIsPublicSafe(publicMeta);
	});
});

describe("operator wallet customer ownership", () => {
	it("binds provisioning to the authenticated user id", async () => {
		const calls: { customerUserId: string; chainId: number; actor?: string | null }[] =
			[];
		const stubManager = {
			provisionOperatorWallet: async (
				customerUserId: string,
				chainId: number,
				actorUserId?: string | null,
			) => {
				calls.push({ customerUserId, chainId, actor: actorUserId });
				return {
					id: "w1",
					operatorAddress: "0x00000000000000000000000000000000000000aa",
					chainId,
					status: "active",
					createdAt: new Date(),
				};
			},
		};

		const svc = new OperatorWalletCustomerService({
			manager: stubManager as never,
		});
		await svc.provisionForAuthenticatedCustomer("authenticated-user", 1952);
		expect(calls).toEqual([
			{
				customerUserId: "authenticated-user",
				chainId: 1952,
				actor: "authenticated-user",
			},
		]);
	});

	it("rejects unsupported chains before touching the manager", async () => {
		const svc = new OperatorWalletCustomerService({
			manager: {
				provisionOperatorWallet: async () => {
					throw new Error("should not be called");
				},
			} as never,
		});
		await expect(svc.provisionForAuthenticatedCustomer("u1", 1)).rejects.toBeInstanceOf(
			OperatorWalletUnsupportedChainError,
		);
	});
});