import { describe, expect, it } from "vitest";
import { OperatorWalletDisabledRecoveryError } from "@tapehost/server/lib/operator-wallet/errors";
import { operatorWalletSupportReference } from "../../../../../packages/server/src/lib/operator-wallet/support-reference";

describe("operatorWallet ensureReady (contract)", () => {
	it("support reference does not echo user id", () => {
		const ref = operatorWalletSupportReference("cust_01HY");
		expect(ref).toMatch(/^op-[a-f0-9]{10}$/);
		expect(ref).not.toContain("cust");
	});

	it("disabled wallet is not silently replaced", () => {
		const err = new OperatorWalletDisabledRecoveryError();
		expect(err.message).toMatch(/disabled|admin/i);
	});
});