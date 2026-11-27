import { describe, expect, it } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { assertSiweMessageMatchesChallenge, buildSiweChallengeMessage } from "./siwe-message";
import { normalizeSiweDomain } from "./origin";

describe("SIWE message validation", () => {
	const account = privateKeyToAccount(generatePrivateKey());
	const chainId = 1952;
	const nonce = "a1b2c3d4e5f67890";
	const domain = "localhost:5173";
	const uri = "http://localhost:5173";
	const issuedAt = new Date("2026-01-01T00:00:00.000Z");
	const expirationTime = new Date("2026-01-01T00:10:00.000Z");

	const built = buildSiweChallengeMessage({
		domain,
		uri,
		walletAddress: account.address,
		chainId,
		nonce,
		issuedAt,
		expirationTime,
	});

	it("rejects wrong domain", () => {
		expect(() =>
			assertSiweMessageMatchesChallenge({
				message: built.message,
				expectedDomain: "evil.example",
				expectedUri: uri,
				expectedNonce: nonce,
				expectedAddress: account.address,
				expectedChainId: chainId,
				now: issuedAt,
			}),
		).toThrow(/domain mismatch/i);
	});

	it("rejects wrong chain ID", () => {
		expect(() =>
			assertSiweMessageMatchesChallenge({
				message: built.message,
				expectedDomain: domain,
				expectedUri: uri,
				expectedNonce: nonce,
				expectedAddress: account.address,
				expectedChainId: 1,
				now: issuedAt,
			}),
		).toThrow(/chain ID mismatch/i);
	});

	it("rejects wrong address", () => {
		expect(() =>
			assertSiweMessageMatchesChallenge({
				message: built.message,
				expectedDomain: domain,
				expectedUri: uri,
				expectedNonce: nonce,
				expectedAddress: "0x0000000000000000000000000000000000000001",
				expectedChainId: chainId,
				now: issuedAt,
			}),
		).toThrow(/address mismatch/i);
	});

	it("rejects expired message", () => {
		expect(() =>
			assertSiweMessageMatchesChallenge({
				message: built.message,
				expectedDomain: domain,
				expectedUri: uri,
				expectedNonce: nonce,
				expectedAddress: account.address,
				expectedChainId: chainId,
				now: new Date("2026-01-02T00:00:00.000Z"),
			}),
		).toThrow(/expired/i);
	});

	it("accepts valid message", () => {
		const parsed = assertSiweMessageMatchesChallenge({
			message: built.message,
			expectedDomain: domain,
			expectedUri: uri,
			expectedNonce: nonce,
			expectedAddress: account.address,
			expectedChainId: chainId,
			now: issuedAt,
		});
		expect(normalizeSiweDomain(parsed.domain)).toBe(
			normalizeSiweDomain(domain),
		);
	});
});