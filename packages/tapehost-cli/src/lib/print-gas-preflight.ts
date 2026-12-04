import * as p from "@clack/prompts";
import type { DeploymentGasPreflightResult } from "./gas-preflight";
import { weiLabel } from "./format-okb-wei";

export const FIRST_DEPLOY_PROVISION_NOTE =
  "This estimate includes one-time on-chain provisioning. Subsequent deployments are normally a smaller charge.";

export function estimateIncludesOneTimeProvision(
  estimate: DeploymentGasPreflightResult["estimate"],
): boolean {
  if (estimate.status !== "ok") {
    return false;
  }
  const provisionWei = estimate.nativeProvisionFeeWei;
  return Boolean(
    provisionWei && BigInt(provisionWei) > 0n && estimate.nativeFeeBreakdown,
  );
}

function row(label: string, value: string) {
  p.log.message(`  ${label.padEnd(36)} ${value}`);
}

/** Full cost breakdown (aligned with the dashboard deployment gas modal). */
export function printDeploymentGasPreflight(
  preflight: DeploymentGasPreflightResult,
) {
  const estimate = preflight.estimate;
  const balance = preflight.balance;
  const symbol = estimate.nativeSymbol ?? "OKB";
  const belowMinimum = preflight.warnBelowMinimum === true;
  const belowRecommended = preflight.warnRecommended === true;
  const fundedEnough = !belowMinimum && !belowRecommended;

  p.log.step("Confirm deployment cost");

  if (estimate.status === "unavailable") {
    p.log.warn("Gas cost estimate is unavailable. Try again before deploying.");
    return;
  }

  if (fundedEnough) {
    p.log.message(
      "Review the estimated cost and your operator balance, then confirm to deploy.",
    );
  } else if (belowMinimum) {
    p.log.warn(
      "Balance is below the estimated minimum — publishing may fail after some steps succeed.",
    );
  } else {
    p.log.warn(
      "Balance is below recommended — the wallet could run dry before all steps finish.",
    );
  }

  const breakdown = estimate.nativeFeeBreakdown;
  const provisionWei = estimate.nativeProvisionFeeWei;

  row(
    "Network",
    `${estimate.networkName ?? "—"}${estimate.chainId != null ? ` (${estimate.chainId})` : ""}`,
  );
  row(
    "Current operator balance",
    balance?.status === "ok" && balance.balanceWei != null
      ? weiLabel(balance.balanceWei, symbol)
      : "Unavailable",
  );
  if (belowMinimum || belowRecommended) {
    row(
      "Recommended balance",
      weiLabel(estimate.recommendedBalanceWei, symbol),
    );
  }

  if (provisionWei && BigInt(provisionWei) > 0n && breakdown) {
    row("Transistor mint", weiLabel(breakdown.transistorMintWei, symbol));
    row("Tapeout fee", weiLabel(breakdown.tapeoutFeeWei, symbol));
    row("Container open fee", weiLabel(breakdown.openFeeWei, symbol));
  }

  row("Estimated gas cost", weiLabel(estimate.estimatedGasCostWei, symbol));

  if (estimate.protocolFeeWei && BigInt(estimate.protocolFeeWei) > 0n) {
    row(
      "DomainBinding protocol fee",
      weiLabel(estimate.protocolFeeWei, symbol),
    );
  }

  row(
    "Estimated minimum total",
    weiLabel(estimate.estimatedMinCostWei, symbol),
  );

  if (!fundedEnough) {
    const shortfall = belowMinimum
      ? preflight.shortfallMinWei
      : preflight.shortfallWei;
    if (shortfall != null) {
      row("Estimated shortfall", weiLabel(shortfall, symbol));
    }
  }

  if (estimate.transactionCount != null) {
    row("Expected transactions", String(estimate.transactionCount));
  }
}

export function lowBalanceConfirmMessage(operatorFundUrl: string): string {
  return `Top up: ${operatorFundUrl}\nOr run \`tapehost operator\` for address and balances.\n\nProceed anyway?`;
}

export function fundedDeployConfirmMessage(): string {
  return "Continue deploy?";
}
