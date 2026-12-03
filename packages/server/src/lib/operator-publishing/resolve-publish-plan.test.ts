import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("../../db", () => ({
	db: {
		select: vi.fn(),
		query: { deployments: { findFirst: vi.fn() } },
	},
}));

vi.mock("../operator-wallet/customer-resolution", () => ({
	resolveCustomerUserIdForApplication: vi.fn(async () => "user-1"),
}));

import { db } from "../../db";
import { resolveOperatorPublishPlan } from "./resolve-publish-plan";

describe("resolveOperatorPublishPlan", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("throws when operator wallet is missing", async () => {
		const limit = vi.fn().mockResolvedValue([]);
		const where = vi.fn().mockReturnValue({ limit });
		const from = vi.fn().mockReturnValue({ where });
		vi.mocked(db.select).mockReturnValue({ from } as never);

		await expect(
			resolveOperatorPublishPlan({
				applicationId: "app-1",
				deploymentId: "dep-1",
				queueId: "q-1",
			}),
		).rejects.toThrow(/operator wallet is missing/i);
	});

	it("returns new-per-deployment when no prior publish", async () => {
		const limit = vi.fn().mockResolvedValue([
			{
				id: "w-1",
				operatorAddress: "0x00000000000000000000000000000000000000aa",
				chainId: 1952,
			},
		]);
		const where = vi.fn().mockReturnValue({ limit });
		const from = vi.fn().mockReturnValue({ where });
		vi.mocked(db.select).mockReturnValue({ from } as never);
		vi.mocked(db.query.deployments.findFirst).mockResolvedValue(undefined);

		const plan = await resolveOperatorPublishPlan({
			applicationId: "app-1",
			deploymentId: "dep-1",
			queueId: "q-1",
		});

		expect(plan.profile).toBe("operator-testnet-1952");
		expect(plan.containerPolicy).toBe("new-per-deployment");
		expect(plan.operatorWalletId).toBe("w-1");
	});

	it("uses profile chain id for new mainnet-fork deploys", async () => {
		const limit = vi.fn().mockResolvedValue([
			{
				id: "w-1",
				operatorAddress: "0x00000000000000000000000000000000000000aa",
				chainId: 1952,
			},
		]);
		const where = vi.fn().mockReturnValue({ limit });
		const from = vi.fn().mockReturnValue({ where });
		vi.mocked(db.select).mockReturnValue({ from } as never);
		vi.mocked(db.query.deployments.findFirst).mockResolvedValue(undefined);

		const plan = await resolveOperatorPublishPlan({
			applicationId: "app-1",
			deploymentId: "dep-1",
			queueId: "q-1",
			networkProfile: "operator-mainnet-fork",
		});

		expect(plan.profile).toBe("operator-mainnet-fork");
		expect(plan.chainId).toBe(196);
	});

	it("sets tapeBindOnly when prior publish succeeded but binding failed", async () => {
		const limit = vi.fn().mockResolvedValue([
			{
				id: "w-1",
				operatorAddress: "0x00000000000000000000000000000000000000aa",
				chainId: 1952,
			},
		]);
		const where = vi.fn().mockReturnValue({ limit });
		const from = vi.fn().mockReturnValue({ where });
		vi.mocked(db.select).mockReturnValue({ from } as never);
		vi.mocked(db.query.deployments.findFirst).mockResolvedValue({
			dewebPublish: {
				profile: "operator-testnet-1952",
				chainId: 1952,
				container: "0x00000000000000000000000000000000000000cc",
				processor: "0x57F319CF056F72F48cF1dbb670F2A3DB007Aa355",
				tokenId: "6",
				siteRegistry: "0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6",
				tapeBinding: {
					bindingStatus: "binding_failed",
					bindingError: "gas estimate: revert",
				},
				tapeUrlReady: false,
			},
		} as never);

		const plan = await resolveOperatorPublishPlan({
			applicationId: "app-1",
			deploymentId: "dep-2",
			queueId: "q-2",
		});

		expect(plan.containerPolicy).toBe("reuse-existing");
		expect(plan.tapeBindOnly).toBe(true);
	});
});