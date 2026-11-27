import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	routerPush: vi.fn(),
	connectAsync: vi.fn(),
	signMessageAsync: vi.fn(),
	disconnectAsync: vi.fn(),
	getSession: vi.fn(),
	signOut: vi.fn(),
	requestWalletChallenge: vi.fn(),
	verifyWalletAuth: vi.fn(),
	accountState: {
		address: "0x0000000000000000000000000000000000000001" as string | undefined,
		chainId: 1952 as number | undefined,
		isConnected: false,
		isConnecting: false,
		connector: { name: "MetaMask" },
	},
}));

vi.mock("next/router", () => ({
	useRouter: () => ({ push: mocks.routerPush }),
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
	useSwitchChain: () => ({ switchChainAsync: vi.fn(), isPending: false }),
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
	requestWalletChallenge: mocks.requestWalletChallenge,
	verifyWalletAuth: mocks.verifyWalletAuth,
	WalletAuthApiError: class WalletAuthApiError extends Error {
		status = 500;
		constructor(message: string, status = 500) {
			super(message);
			this.status = status;
		}
	},
}));

import { useWalletAuthentication } from "./use-wallet-authentication";

describe("useWalletAuthentication flow", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		mocks.accountState = {
			address: "0x0000000000000000000000000000000000000001",
			chainId: 1952,
			isConnected: false,
			isConnecting: false,
			connector: { name: "MetaMask" },
		};
		mocks.connectAsync.mockResolvedValue(undefined);
		mocks.requestWalletChallenge.mockResolvedValue({
			challengeId: "c1",
			message: "Sign in to Tapehost",
			chainId: 1952,
			expiresAt: new Date().toISOString(),
		});
		mocks.signMessageAsync.mockResolvedValue("0xsig");
		mocks.verifyWalletAuth.mockResolvedValue({ success: true });
		mocks.getSession.mockResolvedValue({ data: { session: { id: "s1" } } });
		mocks.signOut.mockResolvedValue(undefined);
	});

	it("completes challenge, sign, verify, and session refresh", async () => {
		const { result, rerender } = renderHook(() => useWalletAuthentication());

		await result.current.handleConnect();
		expect(mocks.connectAsync).toHaveBeenCalled();

		mocks.accountState = {
			...mocks.accountState,
			isConnected: true,
			isConnecting: true,
		};
		rerender();

		mocks.accountState = {
			...mocks.accountState,
			isConnecting: false,
		};
		rerender();

		await waitFor(() => {
			expect(mocks.requestWalletChallenge).toHaveBeenCalled();
			expect(mocks.signMessageAsync).toHaveBeenCalled();
			expect(mocks.verifyWalletAuth).toHaveBeenCalled();
			expect(mocks.getSession).toHaveBeenCalled();
		});

		await waitFor(() =>
			expect(result.current.uiState).toBe("authenticated"),
		);
	});

	it("marks rejected signatures without verifying", async () => {
		mocks.signMessageAsync.mockRejectedValue({ code: 4001 });
		mocks.accountState.isConnected = true;

		const { result } = renderHook(() => useWalletAuthentication());
		await result.current.handleRetry();

		await waitFor(() =>
			expect(result.current.uiState).toBe("signature_rejected"),
		);
		expect(mocks.verifyWalletAuth).not.toHaveBeenCalled();
	});

	it("surfaces backend verification failure", async () => {
		const { WalletAuthApiError } = await import(
			"@/lib/wallet-auth/wallet-auth-api"
		);
		mocks.verifyWalletAuth.mockRejectedValue(
			new WalletAuthApiError("Invalid signature", 401),
		);
		mocks.accountState.isConnected = true;

		const { result } = renderHook(() => useWalletAuthentication());
		await result.current.handleRetry();

		await waitFor(() =>
			expect(result.current.uiState).toBe("verification_failed"),
		);
		expect(result.current.errorMessage).toContain("Invalid signature");
	});
});