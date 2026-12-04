import { createHash } from "node:crypto";
import { resolveDeploymentGasRecommendMultiplierBps } from "../../constants/deployment-gas";
import { resolveDefaultOperatorWalletChainId } from "../../constants/operator-wallet";
import type { DeployableDeWebNetworkProfile } from "../deweb-publish/network";
import { networkDisplayName } from "../deweb-publish/network";
import { normalizeDeploymentNetworkProfile } from "../deweb-publish/deployment-networks";
import { createTapekitPublicClientForProfile } from "../tapekit-operator-delegation/chain-client";
import type { DeploymentGasPlan } from "./deployment-gas-plan";

export type DeploymentGasEstimateStatus = "ok" | "unavailable";

export type DeploymentGasEstimate = {
	status: DeploymentGasEstimateStatus;
	networkProfile: DeployableDeWebNetworkProfile;
	chainId: number;
	networkName: string;
	nativeSymbol: "OKB";
	gasPriceWei: string | null;
	estimatedMinCostWei: string | null;
	/** Gas cost only (excludes DomainBinding native protocol fee). */
	estimatedGasCostWei: string | null;
	/** Native OKB paid to DomainBinding (not gas). */
	protocolFeeWei: string | null;
	/** Transistor + tapeout + open (new container only). */
	nativeProvisionFeeWei: string | null;
	nativeFeeBreakdown: {
		transistorMintWei: string;
		tapeoutFeeWei: string;
		openFeeWei: string;
	} | null;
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
	networkProfile: DeployableDeWebNetworkProfile,
	nativeProvisionFeeWei: bigint = 0n,
): string {
	const payload = {
		chainId,
		networkProfile,
		gasPriceWei: gasPriceWei?.toString() ?? null,
		containerPolicy: plan.containerPolicy,
		transactionCount: plan.transactionCount,
		totalGasUnits: plan.totalGasUnits.toString(),
		protocolFeeWei: plan.protocolFeeWei.toString(),
		nativeProvisionFeeWei: nativeProvisionFeeWei.toString(),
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
	networkProfile?: DeployableDeWebNetworkProfile | string | null,
	nativeProvisionFeeWei: bigint = 0n,
	nativeFeeBreakdown: DeploymentGasEstimate["nativeFeeBreakdown"] = null,
): Promise<DeploymentGasEstimate> {
	const profile = normalizeDeploymentNetworkProfile(networkProfile);
	const feesCheckedAt = new Date().toISOString();
	const networkName = networkDisplayName(profile);

	let gasPriceWei: bigint | null = null;
	try {
		const client = createTapekitPublicClientForProfile(profile, chainId);
		gasPriceWei = await client.getGasPrice();
	} catch {
		return {
			status: "unavailable",
			networkProfile: profile,
			chainId,
			networkName,
			nativeSymbol: "OKB",
			gasPriceWei: null,
			estimatedMinCostWei: null,
			estimatedGasCostWei: null,
			protocolFeeWei: plan.protocolFeeWei.toString(),
			nativeProvisionFeeWei: nativeProvisionFeeWei.toString(),
			nativeFeeBreakdown,
			recommendedBalanceWei: null,
			transactionCount: plan.transactionCount,
			plan,
			estimateDigest: deploymentGasEstimateDigest(
				plan,
				null,
				chainId,
				profile,
				nativeProvisionFeeWei,
			),
			feesCheckedAt,
			confidence: "unavailable",
		};
	}

	const estimatedGasCostWei = plan.totalGasUnits * gasPriceWei;
	const estimatedMinCostWei =
		estimatedGasCostWei + plan.protocolFeeWei + nativeProvisionFeeWei;
	const multiplier = resolveDeploymentGasRecommendMultiplierBps();
	const recommendedBalanceWei = multiplyBps(estimatedMinCostWei, multiplier);

	return {
		status: "ok",
		networkProfile: profile,
		chainId,
		networkName,
		nativeSymbol: "OKB",
		gasPriceWei: gasPriceWei.toString(),
		estimatedMinCostWei: estimatedMinCostWei.toString(),
		estimatedGasCostWei: estimatedGasCostWei.toString(),
		protocolFeeWei: plan.protocolFeeWei.toString(),
		nativeProvisionFeeWei: nativeProvisionFeeWei.toString(),
		nativeFeeBreakdown,
		recommendedBalanceWei: recommendedBalanceWei.toString(),
		transactionCount: plan.transactionCount,
		plan,
		estimateDigest: deploymentGasEstimateDigest(
			plan,
			gasPriceWei,
			chainId,
			profile,
			nativeProvisionFeeWei,
		),
		feesCheckedAt,
		confidence: "profile",
	};
}