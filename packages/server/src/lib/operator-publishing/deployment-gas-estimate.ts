import { createHash } from "node:crypto";
import { resolveDeploymentGasRecommendMultiplierBps } from "../../constants/deployment-gas";
import { resolveOperatorNetworkName } from "../../constants/operator-wallet";
import { resolveDefaultOperatorWalletChainId } from "../../constants/operator-wallet";
import { createTapekitPublicClient } from "../tapekit-operator-delegation/chain-client";
import type { DeploymentGasPlan } from "./deployment-gas-plan";

export type DeploymentGasEstimateStatus = "ok" | "unavailable";

export type DeploymentGasEstimate = {
	status: DeploymentGasEstimateStatus;
	chainId: number;
	networkName: string;
	nativeSymbol: "OKB";
	gasPriceWei: string | null;
	estimatedMinCostWei: string | null;
	/** Gas cost only (excludes DomainBinding native protocol fee). */
	estimatedGasCostWei: string | null;
	/** Native OKB paid to DomainBinding (not gas). */
	protocolFeeWei: string | null;
	recommendedBalanceWei: string | null;
	transactionCount: number;
	plan: DeploymentGasPlan;
	estimateDigest: string;
	feesCheckedAt: string;
	confidence: "profile" | "unavailable";
};

function multiplyBps(value: bigint, bps: bigint): bigint {
	return (value * bps) / 10_000n;
}

export function deploymentGasEstimateDigest(
	plan: DeploymentGasPlan,
	gasPriceWei: bigint | null,
	chainId: number,
): string {
	const payload = {
		chainId,
		gasPriceWei: gasPriceWei?.toString() ?? null,
		containerPolicy: plan.containerPolicy,
		transactionCount: plan.transactionCount,
		totalGasUnits: plan.totalGasUnits.toString(),
		protocolFeeWei: plan.protocolFeeWei.toString(),
		tapeBindOnly: plan.tapeBindOnly ?? false,
		lines: plan.lines.map((line) => ({
			operation: line.operation,
			transactionCount: line.transactionCount,
			gasUnitsPerTx: line.gasUnitsPerTx.toString(),
		})),
	};
	return createHash("sha256")
		.update(JSON.stringify(payload))
		.digest("hex");
}

export async function estimateDeploymentGasCost(
	plan: DeploymentGasPlan,
	chainId: number = resolveDefaultOperatorWalletChainId(),
): Promise<DeploymentGasEstimate> {
	const feesCheckedAt = new Date().toISOString();
	const networkName = resolveOperatorNetworkName(chainId);

	let gasPriceWei: bigint | null = null;
	try {
		const client = createTapekitPublicClient(chainId);
		gasPriceWei = await client.getGasPrice();
	} catch {
		return {
			status: "unavailable",
			chainId,
			networkName,
			nativeSymbol: "OKB",
			gasPriceWei: null,
			estimatedMinCostWei: null,
			estimatedGasCostWei: null,
			protocolFeeWei: plan.protocolFeeWei.toString(),
			recommendedBalanceWei: null,
			transactionCount: plan.transactionCount,
			plan,
			estimateDigest: deploymentGasEstimateDigest(plan, null, chainId),
			feesCheckedAt,
			confidence: "unavailable",
		};
	}

	const estimatedGasCostWei = plan.totalGasUnits * gasPriceWei;
	const estimatedMinCostWei = estimatedGasCostWei + plan.protocolFeeWei;
	const multiplier = resolveDeploymentGasRecommendMultiplierBps();
	const recommendedBalanceWei = multiplyBps(estimatedMinCostWei, multiplier);

	return {
		status: "ok",
		chainId,
		networkName,
		nativeSymbol: "OKB",
		gasPriceWei: gasPriceWei.toString(),
		estimatedMinCostWei: estimatedMinCostWei.toString(),
		estimatedGasCostWei: estimatedGasCostWei.toString(),
		protocolFeeWei: plan.protocolFeeWei.toString(),
		recommendedBalanceWei: recommendedBalanceWei.toString(),
		transactionCount: plan.transactionCount,
		plan,
		estimateDigest: deploymentGasEstimateDigest(plan, gasPriceWei, chainId),
		feesCheckedAt,
		confidence: "profile",
	};
}