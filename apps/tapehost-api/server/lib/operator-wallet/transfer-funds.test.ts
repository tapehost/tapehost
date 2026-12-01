import { describe, expect, it } from "vitest";
import { OperatorWalletTransferError } from "../../../../../packages/server/src/lib/operator-wallet/errors";
import { transferOperatorFunds } from "./transfer-funds";

const wallet = {
	id: "wallet-test",
	operatorAddress: "0x00000000000000000000000000000000000000aa",
	chainId: 1952,
	status: "active",
	createdAt: new Date(),
};

describe("transferOperatorFunds validation", () => {
	it("rejects zero amount", async () => {
		await expect(
			transferOperatorFunds({
				customerUserId: "user-1",
				actorUserId: "user-1",
				wallet,
				to: "0x00000000000000000000000000000000000000bb",
				amountWei: 0n,
			}),
		).rejects.toBeInstanceOf(OperatorWalletTransferError);
	});

	it("rejects invalid recipient", async () => {
		await expect(
			transferOperatorFunds({
				customerUserId: "user-1",
				actorUserId: "user-1",
				wallet,
				to: "not-an-address",
				amountWei: 1n,
			}),
		).rejects.toBeInstanceOf(OperatorWalletTransferError);
	});

	it("rejects transfer to self", async () => {
		await expect(
			transferOperatorFunds({
				customerUserId: "user-1",
				actorUserId: "user-1",
				wallet,
				to: wallet.operatorAddress,
				amountWei: 1n,
			}),
		).rejects.toBeInstanceOf(OperatorWalletTransferError);
	});
});