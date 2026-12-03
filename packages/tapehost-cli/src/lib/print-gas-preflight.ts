import * as p from "@clack/prompts";
import type { DeploymentGasPreflightResult } from "./gas-preflight";
import { weiLabel } from "./format-okb-wei";

function row(label: string, value: string) {
	p.log.message(`  ${label.padEnd(32)} ${value}`);
}

function printGasSummary(preflight: DeploymentGasPreflightResult) {
	const estimate = preflight.estimate;
	const balance = preflight.balance;
	const symbol = estimate.nativeSymbol ?? "OKB";
	if (estimate.status === "unavailable") {
		p.log.warn("Gas cost estimate is unavailable. Try again before deploying.");
		return;
	}
	p.log.step("Deploy cost estimate");
	row("Network", estimate.networkName ?? "—");
	row(
		"Operator balance",
		balance?.status === "ok" && balance.balanceWei != null
			? weiLabel(balance.balanceWei, symbol)
			: "Unavailable",
	);
	row(
		"Estimated minimum total",
		weiLabel(estimate.estimatedMinCostWei, symbol),
	);
}

export function printDeploymentGasPreflight(preflight: DeploymentGasPreflightResult) {
	const estimate = preflight.estimate;
	const balance = preflight.balance;
	const symbol = estimate.nativeSymbol ?? "OKB";
	const belowMinimum = preflight.warnBelowMinimum === true;
	const showFull = preflight.warnRecommended || belowMinimum;

	if (!showFull) {
		printGasSummary(preflight);
		return;
	}

	p.log.step("Deploy cost estimate");
	if (estimate.status === "unavailable") {
		p.log.warn("Gas cost estimate is unavailable. Try again before deploying.");
		return;
	}

	row("Network", estimate.networkName ?? "—");
	row(
		"Current operator balance",
		balance?.status === "ok" && balance.balanceWei != null
			? weiLabel(balance.balanceWei, symbol)
			: "Unavailable",
	);
	if (preflight.warnRecommended) {
		row(
			"Recommended operator balance",
			weiLabel(estimate.recommendedBalanceWei, symbol),
		);
	}
	row("Estimated gas cost", weiLabel(estimate.estimatedGasCostWei, symbol));
	if (
		estimate.protocolFeeWei &&
		BigInt(estimate.protocolFeeWei) > 0n
	) {
		row("Protocol fee", weiLabel(estimate.protocolFeeWei, symbol));
	}
	row("Estimated minimum total", weiLabel(estimate.estimatedMinCostWei, symbol));
	if (preflight.warnRecommended) {
		const shortfall = belowMinimum
			? preflight.shortfallMinWei
			: preflight.shortfallWei;
		if (shortfall != null) {
			row("Estimated shortfall", weiLabel(shortfall, symbol));
		}
	}
	if (belowMinimum) {
		p.log.warn(
			"Balance is below the estimated minimum — publishing may fail partway through.",
		);
	} else if (preflight.warnRecommended) {
		p.log.warn(
			"Balance is below recommended — publish may stop after some transactions succeed.",
		);
	}
}

export function lowBalanceConfirmMessage(operatorFundUrl: string): string {
	return `Top up: ${operatorFundUrl}\nOr run \`tapehost operator\` for address and balances.\n\nContinue anyway?`;
}