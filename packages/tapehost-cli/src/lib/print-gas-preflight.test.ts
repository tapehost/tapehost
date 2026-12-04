import { describe, expect, it, vi } from "vitest";
import * as p from "@clack/prompts";
import type { DeploymentGasPreflightResult } from "./gas-preflight";
import {
  estimateIncludesOneTimeProvision,
  printDeploymentGasPreflight,
} from "./print-gas-preflight";

describe("estimateIncludesOneTimeProvision", () => {
  it("is true when provision breakdown is present", () => {
    expect(
      estimateIncludesOneTimeProvision({
        status: "ok",
        nativeProvisionFeeWei: "82000000000000000",
        nativeFeeBreakdown: {
          transistorMintWei: "1",
          tapeoutFeeWei: "1",
          openFeeWei: "1",
        },
      } as Parameters<typeof estimateIncludesOneTimeProvision>[0]),
    ).toBe(true);
  });

  it("is false for reuse-style estimates without provision", () => {
    expect(
      estimateIncludesOneTimeProvision({
        status: "ok",
        nativeProvisionFeeWei: null,
        nativeFeeBreakdown: null,
      } as Parameters<typeof estimateIncludesOneTimeProvision>[0]),
    ).toBe(false);
  });
});

describe("printDeploymentGasPreflight", () => {
  it("logs full cost breakdown including provision line items", () => {
    const step = vi.spyOn(p.log, "step").mockImplementation(() => {});
    const message = vi.spyOn(p.log, "message").mockImplementation(() => {});
    const warn = vi.spyOn(p.log, "warn").mockImplementation(() => {});

    const preflight = {
      estimate: {
        status: "ok" as const,
        nativeSymbol: "OKB",
        networkName: "X Layer testnet",
        chainId: 1952,
        estimatedGasCostWei: "37600001880",
        estimatedMinCostWei: "82397600001880",
        recommendedBalanceWei: "164795200003760",
        protocolFeeWei: "100000000000000",
        nativeProvisionFeeWei: "82000000000000000",
        nativeFeeBreakdown: {
          transistorMintWei: "960000000000000",
          tapeoutFeeWei: "1300000000000000",
          openFeeWei: "80000000000000000",
        },
        transactionCount: 5,
        estimateDigest: "digest",
      },
      balance: {
        status: "ok" as const,
        balanceWei: "152051985018026506000",
      },
      shortfallWei: "12743214985733494000",
      shortfallMinWei: null,
      warnRecommended: true,
      warnBelowMinimum: false,
      recordId: "rec",
      requiresAcknowledgement: true,
    } satisfies DeploymentGasPreflightResult;

    printDeploymentGasPreflight(preflight);

    expect(step).toHaveBeenCalledWith("Confirm deployment cost");
    expect(warn).toHaveBeenCalledWith(
      "Balance is below recommended — the wallet could run dry before all steps finish.",
    );
    const lines = message.mock.calls.map((c) => String(c[0]));
    expect(lines.some((l) => l.includes("Container open fee"))).toBe(true);
    expect(lines.some((l) => l.includes("Expected transactions"))).toBe(true);
    expect(lines.some((l) => l.includes("Estimated minimum total"))).toBe(true);
    expect(lines.some((l) => l.includes("Recommended balance"))).toBe(true);
    step.mockRestore();
    message.mockRestore();
    warn.mockRestore();
  });

  it("omits recommended balance when current balance is sufficient", () => {
    const step = vi.spyOn(p.log, "step").mockImplementation(() => {});
    const message = vi.spyOn(p.log, "message").mockImplementation(() => {});

    const preflight = {
      estimate: {
        status: "ok" as const,
        nativeSymbol: "OKB",
        networkName: "X Layer testnet",
        chainId: 1952,
        estimatedGasCostWei: "37600001880",
        estimatedMinCostWei: "82397600001880",
        recommendedBalanceWei: "164795200003760",
        protocolFeeWei: null,
        nativeProvisionFeeWei: null,
        nativeFeeBreakdown: null,
        transactionCount: 3,
        estimateDigest: "digest",
      },
      balance: {
        status: "ok" as const,
        balanceWei: "200000000000000000000",
      },
      shortfallWei: null,
      shortfallMinWei: null,
      warnRecommended: false,
      warnBelowMinimum: false,
      recordId: "rec",
      requiresAcknowledgement: false,
    } satisfies DeploymentGasPreflightResult;

    printDeploymentGasPreflight(preflight);

    const lines = message.mock.calls.map((c) => String(c[0]));
    expect(lines.some((l) => l.includes("Recommended balance"))).toBe(false);
    step.mockRestore();
    message.mockRestore();
  });
});
