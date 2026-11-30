import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OperatorProvisioningGate } from "./operator-provisioning-gate";
import { OperatorProvisioningScreen } from "./operator-provisioning-screen";

const useQueryMock = vi.fn();
const useMutationMock = vi.fn();
const useUtilsMock = vi.fn();

vi.mock("@/utils/api", () => ({
	api: {
		useUtils: () => useUtilsMock(),
		operatorWallet: {
			get: {
				useQuery: (...args: unknown[]) => useQueryMock(...args),
			},
			ensureReady: {
				useMutation: () => useMutationMock(),
			},
		},
	},
}));

vi.mock("@/lib/auth-client", () => ({
	authClient: {},
}));

vi.mock("@/src/hooks/use-tapehost-session", () => ({
	useTapehostSession: () => ({
		hasConfirmedSession: true,
		isAuthenticated: true,
		isFetched: true,
		isFetching: false,
		isPending: false,
	}),
}));

vi.mock("@/src/hooks/use-wallet-auth-enabled", () => ({
	useWalletAuthEnabled: () => true,
}));

vi.mock("next/router", () => ({
	useRouter: () => ({ replace: vi.fn() }),
}));

describe("OperatorProvisioningScreen", () => {
	afterEach(() => {
		cleanup();
	});

	it("shows provisioning copy", () => {
		render(
			<OperatorProvisioningScreen
				busy
				errorMessage={null}
				supportReference={null}
				onRetry={() => undefined}
			/>,
		);
		expect(
			screen.getByText(/Preparing your publishing wallet/i),
		).toBeInTheDocument();
	});

	it("shows retry on error", () => {
		const onRetry = vi.fn();
		render(
			<OperatorProvisioningScreen
				busy={false}
				errorMessage="Encryption is not configured"
				supportReference="op-abcdef0123"
				onRetry={onRetry}
			/>,
		);
		expect(screen.getByText(/Try again/i)).toBeInTheDocument();
	});
});

describe("OperatorProvisioningGate", () => {
	afterEach(() => {
		cleanup();
	});

	beforeEach(() => {
		useUtilsMock.mockReturnValue({
			operatorWallet: {
				get: {
					getData: () => undefined,
					setData: vi.fn(),
				},
			},
		});
		useMutationMock.mockReturnValue({
			mutateAsync: vi.fn(),
			isPending: false,
		});
	});

	it("shows provisioning screen while operator wallet query is loading", () => {
		useQueryMock.mockReturnValue({
			data: undefined,
			isPending: true,
			isError: false,
		});

		render(
			<OperatorProvisioningGate>
				<div>Dashboard content</div>
			</OperatorProvisioningGate>,
		);

		expect(screen.queryByText("Dashboard content")).not.toBeInTheDocument();
		expect(
			screen.getByText(/Preparing your publishing wallet/i),
		).toBeInTheDocument();
	});

	it("renders dashboard when wallet already exists", () => {
		useQueryMock.mockReturnValue({
			data: { operatorAddress: "0xabc", chainId: 1952 },
			isPending: false,
		});

		render(
			<OperatorProvisioningGate>
				<div>Dashboard content</div>
			</OperatorProvisioningGate>,
		);

		expect(screen.getByText("Dashboard content")).toBeInTheDocument();
		expect(
			screen.queryByText(/Preparing your publishing wallet/i),
		).not.toBeInTheDocument();
	});
});