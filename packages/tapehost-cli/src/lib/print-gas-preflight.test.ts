import { describe, expect, it, vi } from "vitest";
import * as p from "@clack/prompts";
import type { DeploymentGasPreflightResult } from "./gas-preflight";
import { printDeploymentGasPreflight } from "./print-gas-preflight";

describe("printDeploymentGasPreflight", () => {
	it("logs cost rows for ok estimate", () => {
		const step = vi.spyOn(p.log, "step").mockImplementation(() => {});
		const message = vi.spyOn(p.log, "message").mockImplementation(() => {});

		const preflight = {
			estimate: {
				status: "ok" as const,
				nativeSymbol: "OKB",
				networkName: "X Layer testnet",
				chainId: 1952,
				estimatedGasCostWei: "1000000000000000000",
				estimatedMinCostWei: "1000000000000000000",
				recommendedBalanceWei: "2000000000000000000",
				transactionCount: 3,
				estimateDigest: "digest",
			},
			balance: {
				status: "ok" as const,
				balanceWei: "1500000000000000000",
			},
			shortfallWei: null,
			shortfallMinWei: null,
			warnRecommended: false,
			warnBelowMinimum: false,
			recordId: "rec",
			requiresAcknowledgement: false,
		} satisfies DeploymentGasPreflightResult;

		printDeploymentGasPreflight(preflight);

		expect(step).toHaveBeenCalledWith("Deploy cost estimate");
		expect(
			message.mock.calls.some((c) =>
				String(c[0]).includes("Estimated minimum total"),
			),
		).toBe(true);
		step.mockRestore();
		message.mockRestore();
	});
});