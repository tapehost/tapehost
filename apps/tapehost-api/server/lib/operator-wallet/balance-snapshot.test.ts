import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("../../../../../packages/server/src/lib/operator-wallet/on-chain-balance", () => ({
	fetchOperatorWalletBalanceWei: vi.fn(),
}));

import { fetchOperatorWalletBalanceWei } from "../../../../../packages/server/src/lib/operator-wallet/on-chain-balance";
import { fetchOperatorWalletBalanceSnapshot } from "../../../../../packages/server/src/lib/operator-wallet/balance-snapshot";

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
		expect(snap.isLowBalance).toBe(false);
	});
});