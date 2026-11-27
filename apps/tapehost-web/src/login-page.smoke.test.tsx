import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import LoginPage from "../pages-next/login";

vi.mock("@/utils/api", () => {
	const useQuery = () => ({ data: true, isError: false, isPending: false });
	return {
		api: {
			useUtils: () => ({ invalidate: vi.fn() }),
			settings: {
				isWalletAuthEnabled: { useQuery },
				getAuthLoginProviders: {
					useQuery: () => ({
						data: { github: true, google: false },
						isError: false,
					}),
				},
				isCloud: { useQuery: () => ({ data: true }) },
				isServerless: { useQuery: () => ({ data: true }) },
			},
			whitelabeling: {
				getPublic: {
					useQuery: () => ({ data: null, isError: false }),
				},
			},
			Provider: ({ children }: { children: React.ReactNode }) => children,
			createClient: () => ({}),
		},
		createTrpcClient: () => ({}),
	};
});

vi.mock("@/lib/auth-client", () => ({
	authClient: {
		getSession: vi.fn().mockResolvedValue({ data: null, error: null }),
	},
}));

vi.mock("wagmi", () => ({
	useAccount: () => ({
		address: undefined,
		isConnected: false,
		isConnecting: false,
		connector: undefined,
		chainId: undefined,
	}),
	useDisconnect: () => ({ disconnectAsync: vi.fn() }),
	useSwitchChain: () => ({ switchChainAsync: vi.fn(), isPending: false }),
	useSignMessage: () => ({ signMessageAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/lib/wagmi/use-evm-wallet-connect", () => ({
	useEvmWalletConnect: () => ({
		openWalletModal: vi.fn(),
		hasConnectModal: true,
	}),
}));

describe("LoginPage", () => {
	it("shows Welcome back", async () => {
		const queryClient = new QueryClient({
			defaultOptions: { queries: { retry: false } },
		});
		render(
			<QueryClientProvider client={queryClient}>
				<MemoryRouter initialEntries={["/login"]}>
					<LoginPage />
				</MemoryRouter>
			</QueryClientProvider>,
		);
		await waitFor(
			() => {
				expect(screen.getByText(/welcome back/i)).toBeInTheDocument();
			},
			{ timeout: 3000 },
		);
	});
});