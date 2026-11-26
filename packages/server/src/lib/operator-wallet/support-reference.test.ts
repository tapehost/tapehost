import { describe, expect, it } from "vitest";
import { operatorWalletSupportReference } from "./support-reference";

describe("operatorWalletSupportReference", () => {
	it("is stable and opaque", () => {
		const a = operatorWalletSupportReference("user-abc");
		const b = operatorWalletSupportReference("user-abc");
		expect(a).toBe(b);
		expect(a).toMatch(/^op-[a-f0-9]{10}$/);
		expect(a).not.toContain("user-abc");
	});
});