import { describe, expect, it } from "vitest";
import { auditUserEmailLabel, isDeliverableUserEmail } from "./user-contact";

describe("user-contact helpers", () => {
	it("rejects synthetic wallet emails for delivery", () => {
		expect(isDeliverableUserEmail("0xab@wallet.tapehost")).toBe(false);
		expect(isDeliverableUserEmail("12345@github.tapehost")).toBe(false);
		expect(isDeliverableUserEmail(" billing@corp.com ")).toBe(true);
	});

	it("uses wallet address in audit label when email is synthetic", () => {
		expect(
			auditUserEmailLabel({
				email: "0xab@wallet.tapehost",
				primaryWalletAddress: "0xAbCdEf0000000000000000000000000000000001",
			}),
		).toBe("0xabcdef0000000000000000000000000000000001");
	});
});