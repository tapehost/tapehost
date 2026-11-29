import { describe, expect, it } from "vitest";
import { verifyMessage } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { buildSiweChallengeMessage } from "./siwe-message";
import { checkRateLimit, resetRateLimits } from "./rate-limit";
import { walletSyntheticEmail, isWalletSyntheticEmail } from "./synthetic-email";
import { assertSiweSignatureValid } from "./verify-signature";

describe("wallet auth core", () => {
	it("verifies valid personal_sign signature with viem", async () => {
		const account = privateKeyToAccount(generatePrivateKey());
		const built = buildSiweChallengeMessage({
			domain: "localhost:5173",
			uri: "http://localhost:5173",
			walletAddress: account.address,
			chainId: 1952,
			nonce: "abcd1234567890ef",
			issuedAt: new Date(),
			expirationTime: new Date(Date.now() + 600_000),
		});
		const signature = await account.signMessage({ message: built.message });
		const valid = await verifyMessage({
			address: account.address,
			message: built.message,
			signature,
		});
		expect(valid).toBe(true);
	});

	it("uses synthetic wallet emails", () => {
		const email = walletSyntheticEmail(
			"0xF39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
		);
		expect(email).toBe(
			"0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266@wallet.tapehost",
		);
		expect(isWalletSyntheticEmail(email)).toBe(true);
	});

	it("rejects malformed signatures with UNAUTHORIZED instead of throwing viem errors", async () => {
		const account = privateKeyToAccount(generatePrivateKey());
		await expect(
			assertSiweSignatureValid({
				address: account.address,
				message: "test message",
				signature: `0x${"11".repeat(65)}`,
			}),
		).rejects.toMatchObject({
			status: "UNAUTHORIZED",
			body: { message: "Invalid signature" },
		});
	});

	it("rate limits keys", () => {
		resetRateLimits();
		expect(checkRateLimit("k", 60, 2)).toBe(true);
		expect(checkRateLimit("k", 60, 2)).toBe(true);
		expect(checkRateLimit("k", 60, 2)).toBe(false);
	});
});