import { describe, expect, it } from "vitest";
import {
	canManageOrgOperatorWallet,
	canUseLinkedWalletAsTransferRecipient,
	isOperatorBalanceTransferable,
	isWalletConnectSignInAccount,
} from "./transfer-eligibility";

describe("transfer eligibility", () => {
	it("allows transfer only for positive ok balances", () => {
		expect(
			isOperatorBalanceTransferable({
				status: "ok",
				balanceWei: "1",
			}),
		).toBe(true);
		expect(
			isOperatorBalanceTransferable({
				status: "ok",
				balanceWei: "0",
			}),
		).toBe(false);
		expect(
			isOperatorBalanceTransferable({
				status: "unavailable",
				balanceWei: "1",
			}),
		).toBe(false);
	});

	it("hides linked wallet shortcut without a distinct recipient", () => {
		const operator = "0x00000000000000000000000000000000000000aa";
		expect(canUseLinkedWalletAsTransferRecipient(null, operator)).toBe(false);
		expect(canUseLinkedWalletAsTransferRecipient(operator, operator)).toBe(
			false,
		);
		expect(
			canUseLinkedWalletAsTransferRecipient(
				"0x00000000000000000000000000000000000000bb",
				operator,
			),
		).toBe(true);
	});

	it("detects wallet-only vs email-plus-linked-wallet sign-in", () => {
		expect(
			isWalletConnectSignInAccount({ isLinked: true, otherAuthMethods: 0 }),
		).toBe(true);
		expect(
			isWalletConnectSignInAccount({ isLinked: true, otherAuthMethods: 1 }),
		).toBe(false);
		expect(isWalletConnectSignInAccount({ isLinked: false, otherAuthMethods: 0 })).toBe(
			false,
		);
	});

	it("allows operator wallet transfer only for org owner on serverless", () => {
		expect(
			canManageOrgOperatorWallet({
				isServerless: true,
				organizationOwnerId: "owner-1",
				currentUserId: "member-1",
			}),
		).toBe(false);
		expect(
			canManageOrgOperatorWallet({
				isServerless: true,
				organizationOwnerId: "owner-1",
				currentUserId: "owner-1",
			}),
		).toBe(true);
		expect(
			canManageOrgOperatorWallet({
				isServerless: false,
				organizationOwnerId: "owner-1",
				currentUserId: "member-1",
			}),
		).toBe(true);
	});
});