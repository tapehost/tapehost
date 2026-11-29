import { describe, expect, it, vi, beforeEach } from "vitest";
import { buildDeploymentGasPlan } from "./deployment-gas-plan";
import { estimateDeploymentGasCost } from "./deployment-gas-estimate";

vi.mock("../tapekit-operator-delegation/chain-client", () => ({
	createTapekitPublicClient: vi.fn(() => ({
		getGasPrice: vi.fn(async () => 1_000_000_000n),
	})),
}));

describe("deployment gas plan", () => {
	it("includes mint and open for new sites", () => {
		const plan = buildDeploymentGasPlan({
			containerPolicy: "new-per-deployment",
			files: [
				{ sizeBytes: 50_000 },
				{ sizeBytes: 1000 },
			],
		});
		expect(plan.transactionCount).toBeGreaterThan(4);
		expect(plan.lines.some((l) => l.operation === "mint")).toBe(true);
		expect(plan.lines.some((l) => l.operation === "open")).toBe(true);
	});

	it("skips mint and open for new mainnet-fork deploys", () => {
		const plan = buildDeploymentGasPlan({
			containerPolicy: "new-per-deployment",
			networkProfile: "operator-mainnet-fork",
			files: [{ sizeBytes: 1000 }],
		});
		expect(plan.lines.some((l) => l.operation === "mint")).toBe(false);
		expect(plan.lines.some((l) => l.operation === "open")).toBe(false);
		expect(plan.lines.some((l) => l.operation === "put_file")).toBe(true);
	});

	it("skips mint/open on redeploy", () => {
		const plan = buildDeploymentGasPlan({
			containerPolicy: "reuse-existing",
			files: [{ sizeBytes: 500 }],
		});
		expect(plan.lines.some((l) => l.operation === "mint")).toBe(false);
		expect(plan.lines.some((l) => l.operation === "domain_bind")).toBe(true);
		expect(plan.protocolFeeWei).toBeGreaterThan(0n);
		expect(plan.transactionCount).toBe(3);
	});

	it("bind-only plan charges binding gas and protocol fee only", () => {
		const plan = buildDeploymentGasPlan({
			containerPolicy: "reuse-existing",
			tapeBindOnly: true,
			files: [],
		});
		expect(plan.tapeBindOnly).toBe(true);
		expect(plan.lines).toHaveLength(1);
		expect(plan.lines[0]?.operation).toBe("domain_bind");
		expect(plan.protocolFeeWei).toBeGreaterThan(0n);
	});

	it("counts chunked uploads on new deploy", () => {
		const plan = buildDeploymentGasPlan({
			containerPolicy: "new-per-deployment",
			files: [{ sizeBytes: 48_000 }],
		});
		const put = plan.lines.find((l) => l.operation === "put_file");
		expect(put?.transactionCount).toBe(2);
	});
});

describe("estimateDeploymentGasCost", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("applies 2x recommended multiplier by default", async () => {
		const plan = buildDeploymentGasPlan({
			containerPolicy: "reuse-existing",
			files: [{ sizeBytes: 1000 }],
		});
		const est = await estimateDeploymentGasCost(plan, 1952);
		expect(est.status).toBe("ok");
		const min = BigInt(est.estimatedMinCostWei!);
		const rec = BigInt(est.recommendedBalanceWei!);
		expect(rec).toBe(min * 2n);
	});
});