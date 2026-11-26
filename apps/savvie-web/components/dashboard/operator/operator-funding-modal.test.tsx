import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("qrcode", () => ({
	default: { toDataURL: vi.fn(async () => "data:image/png;base64,abc") },
}));

vi.mock("@/components/wallet/explorer-address", () => ({
	ExplorerAddress: ({ address }: { address: string }) => <span>{address}</span>,
}));

import { OperatorFundingModal } from "./operator-funding-modal";

const snapshot = {
	operatorAddress: "0x00000000000000000000000000000000000000aa",
	chainId: 1952,
	networkName: "X Layer Testnet",
	nativeSymbol: "OKB" as const,
	balanceWei: "1000000000000000",
	lowBalanceWarningWei: "10000000000000000000",
	isLowBalance: true,
	status: "ok" as const,
	checkedAt: new Date().toISOString(),
};

describe("OperatorFundingModal", () => {
	it("renders low balance copy and actions", () => {
		const onRemind = vi.fn();
		render(
			<MemoryRouter>
				<OperatorFundingModal
					open
					onOpenChange={vi.fn()}
					snapshot={snapshot}
					onRemindLater={onRemind}
					onRefreshBalance={async () => undefined}
					refreshing={false}
				/>
			</MemoryRouter>,
		);
		expect(
			screen.getByText(/Your publishing wallet needs funding/i),
		).toBeInTheDocument();
		expect(screen.getByText(/Copy address/i)).toBeInTheDocument();
		fireEvent.click(screen.getByText(/Remind me later/i));
		expect(onRemind).toHaveBeenCalled();
	});
});