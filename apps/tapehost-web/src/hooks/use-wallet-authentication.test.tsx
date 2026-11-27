import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	connectAsync: vi.fn(),
	signMessageAsync: vi.fn(),
	switchChainAsync: vi.fn(),
	disconnectAsync: vi.fn(),
	getSession: vi.fn(),
	signOut: vi.fn(),
	accountState: {
		address: "0x0000000000000000000000000000000000000001" as string | undefined,
		chainId: 1,
		isConnected: true,
		isConnecting: false,
		connector: { name: "MetaMask" },
	},
}));

vi.mock("next/router", () => ({
	useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/wagmi/use-evm-wallet-connect", () => ({
	useEvmWalletConnect: () => ({
		openWalletModal: mocks.connectAsync,
		hasConnectModal: true,
	}),
}));

vi.mock("wagmi", () => ({
	useAccount: () => mocks.accountState,
	useDisconnect: () => ({ disconnectAsync: mocks.disconnectAsync }),
	useSwitchChain: () => ({
		switchChainAsync: mocks.switchChainAsync,
		isPending: false,
	}),
	useSignMessage: () => ({
		signMessageAsync: mocks.signMessageAsync,
		isPending: false,
	}),
}));

vi.mock("@/lib/auth-client", () => ({
	authClient: {
		getSession: mocks.getSession,
		signOut: mocks.signOut,
	},
}));

vi.mock("@/lib/wallet-auth/wallet-auth-api", () => ({
	requestWalletChallenge: vi.fn(),
	verifyWalletAuth: vi.fn(),
	WalletAuthApiError: class extends Error {
		status = 500;
	},
}));

import { useWalletAuthentication } from "./use-wallet-authentication";

describe("useWalletAuthentication", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.accountState = {
			address: "0x0000000000000000000000000000000000000001",
			chainId: 1,
			isConnected: true,
			isConnecting: false,
			connector: { name: "MetaMask" },
		};
		mocks.disconnectAsync.mockImplementation(async () => {
			mocks.accountState.isConnected = false;
			mocks.accountState.address = undefined;
		});
		mocks.getSession.mockResolvedValue({ data: { session: { id: "s1" } } });
		mocks.signOut.mockResolvedValue(undefined);
	});

	it("marks unsupported networks without calling the API", async () => {
		const { result } = renderHook(() => useWalletAuthentication());
		await waitFor(() =>
			expect(result.current.uiState).toBe("unsupported_network"),
		);
		const { requestWalletChallenge } = await import(
			"@/lib/wallet-auth/wallet-auth-api"
		);
		expect(requestWalletChallenge).not.toHaveBeenCalled();
	});

	it("disconnect resets to disconnected", async () => {
		const { result, rerender } = renderHook(() => useWalletAuthentication());
		await result.current.handleDisconnect();
		rerender();
		expect(mocks.signOut).toHaveBeenCalled();
		expect(mocks.disconnectAsync).toHaveBeenCalled();
		expect(result.current.uiState).toBe("disconnected");
	});
});