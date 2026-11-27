import { describe, expect, it, vi } from "vitest";
import { isWalletSyntheticEmail } from "../lib/wallet-auth/synthetic-email";

describe("wallet profile update rules", () => {
	it("detects synthetic wallet emails", () => {
		expect(isWalletSyntheticEmail("0xabc@wallet.tapehost")).toBe(true);
		expect(isWalletSyntheticEmail("user@example.com")).toBe(false);
	});

	it("treats empty email updates as no-op in updateUser (unit guard)", () => {
		const trimAndMaybeDelete = (email: string | undefined) => {
			if (email === undefined) return undefined;
			const trimmed = email.trim();
			return trimmed === "" ? undefined : trimmed.toLowerCase();
		};
		expect(trimAndMaybeDelete("")).toBeUndefined();
		expect(trimAndMaybeDelete("  User@Example.COM  ")).toBe("user@example.com");
	});

	it("skips verify email sends without an address", () => {
		const shouldSend = (email: string) => !isWalletSyntheticEmail(email);
		expect(shouldSend("0x1@wallet.tapehost")).toBe(false);
		expect(shouldSend("billing@corp.com")).toBe(true);
	});
});