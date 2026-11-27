import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConnectWalletLogin } from "./connect-wallet-login";

const handleConnect = vi.fn();
const handleSwitchNetwork = vi.fn();
const handleRetry = vi.fn();
const handleDisconnect = vi.fn();

vi.mock("@/src/hooks/use-wallet-authentication", () => ({
	useWalletAuthentication: () => ({
		uiState: "disconnected",
		errorMessage: null,
		address: undefined,
		connectorName: undefined,
		preferredChainName: "X Layer Testnet",
		preferredChainId: 1952,
		busy: false,
		handleConnect,
		handleSwitchNetwork,
		handleRetry,
		handleDisconnect,
		isConnected: false,
	}),
}));

describe("ConnectWalletLogin", () => {
	it("invokes wallet connect on primary CTA", async () => {
		render(<ConnectWalletLogin />);
		const user = userEvent.setup();
		await user.click(screen.getByRole("button", { name: /connect wallet/i }));
		expect(handleConnect).toHaveBeenCalledTimes(1);
	});
});