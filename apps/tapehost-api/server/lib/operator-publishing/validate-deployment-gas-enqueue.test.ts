import { describe, expect, it, vi, beforeEach } from "vitest";

const mockPreflight = vi.fn();

vi.mock("../../../../../packages/server/src/db", () => ({
	db: {
		query: {
			applications: {
				findFirst: vi.fn(async () => ({ buildType: "static" })),
			},
		},
	},
}));

vi.mock(
	"../../../../../packages/server/src/lib/operator-publishing/deployment-gas-preflight",
	() => ({
		runDeploymentGasPreflight: (...args: unknown[]) => mockPreflight(...args),
	}),
);

vi.mock(
	"../../../../../packages/server/src/lib/operator-wallet/customer-service",
	() => ({
		OperatorWalletCustomerService: vi.fn(),
	}),
);

import { validateDeploymentGasEnqueue } from "../../../../../packages/server/src/lib/operator-publishing/validate-deployment-gas-enqueue";

describe("validateDeploymentGasEnqueue", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		delete process.env.TAPEHOST_ENABLE_MAINNET_FORK;
	});

	it("rejects mainnet profile when fork deploys are disabled", async () => {
		await expect(
			validateDeploymentGasEnqueue({
				applicationId: "app-1",
				customerUserId: "user-1",
				networkProfile: "operator-mainnet-fork",
			}),
		).rejects.toThrow(/temporarily unavailable/);
		expect(mockPreflight).not.toHaveBeenCalled();
	});

	it("allows deploy when balance is above recommendation", async () => {
		mockPreflight.mockResolvedValue({
			warnRecommended: false,
			estimate: { status: "ok", estimateDigest: "abc" },
		});
		await expect(
			validateDeploymentGasEnqueue({
				applicationId: "app-1",
				customerUserId: "user-1",
			}),
		).resolves.toBeUndefined();
	});

	it("rejects when low balance without acknowledgement", async () => {
		mockPreflight.mockResolvedValue({
			warnRecommended: true,
			estimate: { status: "ok", estimateDigest: "abc" },
		});
		await expect(
			validateDeploymentGasEnqueue({
				applicationId: "app-1",
				customerUserId: "user-1",
			}),
		).rejects.toThrow(/recommended amount/);
	});

	it("rejects stale acknowledgement digest", async () => {
		mockPreflight.mockResolvedValue({
			warnRecommended: true,
			estimate: { status: "ok", estimateDigest: "fresh" },
		});
		await expect(
			validateDeploymentGasEnqueue({
				applicationId: "app-1",
				customerUserId: "user-1",
				gasPreflightAck: {
					estimateDigest: "stale",
					proceedDespiteLowBalance: true,
				},
			}),
		).rejects.toThrow(/estimate changed/);
	});

	it("rejects when RPC estimate unavailable", async () => {
		mockPreflight.mockResolvedValue({
			warnRecommended: false,
			estimate: { status: "unavailable", estimateDigest: "x" },
		});
		await expect(
			validateDeploymentGasEnqueue({
				applicationId: "app-1",
				customerUserId: "user-1",
			}),
		).rejects.toThrow(/unavailable/);
	});
});