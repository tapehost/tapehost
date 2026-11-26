import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("./on-chain-balance", () => ({
	fetchOperatorWalletBalanceWei: vi.fn(),
}));

import { fetchOperatorWalletBalanceWei } from "./on-chain-balance";
import { fetchOperatorWalletBalanceSnapshot } from "./balance-snapshot";

describe("fetchOperatorWalletBalanceSnapshot", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("marks healthy balance", async () => {
		vi.mocked(fetchOperatorWalletBalanceWei).mockResolvedValue(
			5_000_000_000_000_000_000n,
		);
		const snap = await fetchOperatorWalletBalanceSnapshot({
			operatorAddress: "0x00000000000000000000000000000000000000aa",
			chainId: 1952,
		});
		expect(snap.status).toBe("ok");
		expect(snap.isLowBalance).toBe(false);
		expect(snap.balanceWei).toBe("5000000000000000000");
		expect(snap.networkName).toBe("X Layer Testnet");
	});

	it("marks low and zero balance without float", async () => {
		vi.mocked(fetchOperatorWalletBalanceWei).mockResolvedValue(0n);
		const snap = await fetchOperatorWalletBalanceSnapshot({
			operatorAddress: "0x00000000000000000000000000000000000000aa",
			chainId: 1952,
		});
		expect(snap.isLowBalance).toBe(true);
		expect(snap.balanceWei).toBe("0");
	});

	it("does not report zero on RPC failure", async () => {
		vi.mocked(fetchOperatorWalletBalanceWei).mockRejectedValue(
			new Error("rpc down"),
		);
		const snap = await fetchOperatorWalletBalanceSnapshot({
			operatorAddress: "0x00000000000000000000000000000000000000aa",
			chainId: 1952,
		});
		expect(snap.status).toBe("unavailable");
		expect(snap.balanceWei).toBeNull();
		expect(snap.isLowBalance).toBeNull();
	});
});