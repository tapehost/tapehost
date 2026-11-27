import { afterEach, describe, expect, it } from "vitest";
import { buildOperatorKeyEncryptionContext } from "./encryption-context";
import {
	decodeOperatorWalletMasterKey,
	OperatorWalletMasterKeyError,
} from "./master-key";
import { LocalAes256GcmKeyEncryptionProvider } from "./local-aes-gcm-provider";
import { generateOperatorWalletKey } from "./generate";
import { privateKeyToAccount } from "viem/accounts";

const TEST_KEY_HEX = "a".repeat(64);

afterEach(() => {
	delete process.env.TAPEHOST_OPERATOR_WALLET_MASTER_KEY;
});

describe("operator wallet master key", () => {
	it("accepts 32-byte hex", () => {
		expect(decodeOperatorWalletMasterKey(TEST_KEY_HEX).length).toBe(32);
	});

	it("rejects wrong length", () => {
		expect(() => decodeOperatorWalletMasterKey("abcd")).toThrow(
			OperatorWalletMasterKeyError,
		);
	});
});

describe("local AES-256-GCM provider", () => {
	const provider = new LocalAes256GcmKeyEncryptionProvider(
		decodeOperatorWalletMasterKey(TEST_KEY_HEX),
	);

	const ctx = buildOperatorKeyEncryptionContext("user-1", "wallet-1", 1952);

	it("encrypts and decrypts round-trip", () => {
		const plain = new TextEncoder().encode("secret");
		const ct = provider.encrypt(plain, ctx);
		expect(ct.startsWith("tapehost:opkey:v1:")).toBe(true);
		expect(decoder.decode(provider.decrypt(ct, ctx))).toBe("secret");
	});

	it("rejects wrong encryption context", () => {
		const ct = provider.encrypt(new Uint8Array([1, 2, 3]), ctx);
		const other = { ...ctx, customerUserId: "user-2" };
		expect(() => provider.decrypt(ct, other)).toThrow(/decryption failed/i);
	});

	it("rejects tampered ciphertext", () => {
		const ct = provider.encrypt(new Uint8Array([9]), ctx);
		const payload = Buffer.from(ct.slice("tapehost:opkey:v1:".length), "base64");
		payload[payload.length - 1] ^= 0xff;
		const tampered = `tapehost:opkey:v1:${payload.toString("base64")}`;
		expect(() => provider.decrypt(tampered, ctx)).toThrow(/decryption failed/i);
	});

	it("rejects malformed ciphertext", () => {
		expect(() => provider.decrypt("not-valid", ctx)).toThrow(/malformed|unsupported/i);
	});

	it("rejects foreign ciphertext version", () => {
		expect(() => provider.decrypt("tapehost:opkey:v99:AA==", ctx)).toThrow(
			/unsupported/i,
		);
	});
});

describe("operator wallet generation", () => {
	it("derives a checksummed Ethereum address", () => {
		const { address, privateKeyHex } = generateOperatorWalletKey();
		expect(address).toMatch(/^0x[0-9a-fA-F]{40}$/);
		expect(privateKeyToAccount(privateKeyHex).address).toBe(address);
	});

	it("generates distinct keys per call", () => {
		const a = generateOperatorWalletKey();
		const b = generateOperatorWalletKey();
		expect(a.address).not.toBe(b.address);
		expect(a.privateKeyHex).not.toBe(b.privateKeyHex);
	});
});

const decoder = new TextDecoder();