import { describe, expect, it } from "vitest";
import {
	getPublicEmailForForm,
	getUserDisplayName,
	getUserSecondaryLabel,
} from "./user-identity";

describe("user-identity", () => {
	it("prefers configured name over wallet", () => {
		expect(
			getUserDisplayName({
				firstName: "Ada",
				lastName: "Lovelace",
				primaryWalletAddress: "0x0000000000000000000000000000000000000001",
			}),
		).toBe("Ada Lovelace");
	});

	it("shows shortened wallet without synthetic email", () => {
		const user = {
			email: "0xabc@wallet.tapehost",
			primaryWalletAddress: "0x00000000000000000000000000000000000000ab",
			firstName: "",
			lastName: "",
		};
		expect(getUserDisplayName(user)).toBe("0x0000…00ab");
		expect(getUserSecondaryLabel(user)).toBe("0x0000…00ab");
	});

	it("hides synthetic email in profile forms", () => {
		expect(getPublicEmailForForm("a@wallet.tapehost")).toBe("");
		expect(getPublicEmailForForm("real@example.com")).toBe("real@example.com");
	});
});