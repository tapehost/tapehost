import {
	chunkCountForPublishBytes,
	DEPLOYMENT_GAS_PROFILE,
	domainBindingProtocolFeeWei,
} from "../../constants/deployment-gas";
import type { DeployableDeWebNetworkProfile } from "../deweb-publish/network";

export type DeploymentGasPlanOperation =
	| "mint"
	| "open"
	| "put_file"
	| "set_fallback"
	| "domain_bind";

export type DeploymentGasPlanLine = {
	operation: DeploymentGasPlanOperation;
	transactionCount: number;
	gasUnitsPerTx: bigint;
};

export type DeploymentGasPlan = {
	containerPolicy: "new-per-deployment" | "reuse-existing";
	tapeBindOnly?: boolean;
	lines: DeploymentGasPlanLine[];
	transactionCount: number;
	totalGasUnits: bigint;
	/** Native value sent with DomainBinding.bind (not gas). */
	protocolFeeWei: bigint;
	fileCount: number;
	artifactSource: "manifest" | "provided" | "inferred";
};

export type DeploymentGasArtifactFile = {
	path?: string;
	sizeBytes: number;
};

function putFileTransactions(
	sizeBytes: number,
): { count: number; gasPerTx: bigint } {
	const count = chunkCountForPublishBytes(sizeBytes);
	if (count === 1) {
		return { count, gasPerTx: DEPLOYMENT_GAS_PROFILE.putFileSingle };
	}
	return { count, gasPerTx: DEPLOYMENT_GAS_PROFILE.putFileChunk };
}

export function buildDeploymentGasPlan(input: {
	containerPolicy: "new-per-deployment" | "reuse-existing";
	files: DeploymentGasArtifactFile[];
	includeSetFallback?: boolean;
	includeDomainBinding?: boolean;
	tapeBindOnly?: boolean;
	protocolFeeWei?: bigint;
	artifactSource?: DeploymentGasPlan["artifactSource"];
	/** Local mainnet fork mints via impersonated tapeout; operator pays uploads + bind only. */
	networkProfile?: DeployableDeWebNetworkProfile | null;
}): DeploymentGasPlan {
	const tapeBindOnly = input.tapeBindOnly === true;
	const includeDomainBinding = input.includeDomainBinding ?? true;
	const protocolFeeWei =
		input.protocolFeeWei ??
		(includeDomainBinding ? domainBindingProtocolFeeWei() : 0n);

	if (tapeBindOnly) {
		const lines: DeploymentGasPlanLine[] = [
			{
				operation: "domain_bind",
				transactionCount: 1,
				gasUnitsPerTx: DEPLOYMENT_GAS_PROFILE.domainBind,
			},
		];
		return {
			containerPolicy: "reuse-existing",
			tapeBindOnly: true,
			lines,
			transactionCount: 1,
			totalGasUnits: DEPLOYMENT_GAS_PROFILE.domainBind,
			protocolFeeWei,
			fileCount: 0,
			artifactSource: input.artifactSource ?? "inferred",
		};
	}

	const includeSetFallback = input.includeSetFallback ?? true;
	const lines: DeploymentGasPlanLine[] = [];
	let totalGasUnits = 0n;
	let transactionCount = 0;

	const skipHarnessMintOpen =
		input.networkProfile === "operator-mainnet-fork" &&
		input.containerPolicy === "new-per-deployment";
	if (input.containerPolicy === "new-per-deployment" && !skipHarnessMintOpen) {
		for (const step of [
			{ operation: "mint" as const, gas: DEPLOYMENT_GAS_PROFILE.mint },
			{ operation: "open" as const, gas: DEPLOYMENT_GAS_PROFILE.open },
		]) {
			lines.push({
				operation: step.operation,
				transactionCount: 1,
				gasUnitsPerTx: step.gas,
			});
			transactionCount += 1;
			totalGasUnits += step.gas;
		}
	}

	let putTxCount = 0;
	let putGasSum = 0n;
	for (const file of input.files) {
		const { count, gasPerTx } = putFileTransactions(file.sizeBytes);
		putTxCount += count;
		putGasSum += gasPerTx * BigInt(count);
	}
	if (putTxCount > 0) {
		lines.push({
			operation: "put_file",
			transactionCount: putTxCount,
			gasUnitsPerTx: putGasSum / BigInt(putTxCount),
		});
		transactionCount += putTxCount;
		totalGasUnits += putGasSum;
	}

	if (includeSetFallback && input.files.length > 0) {
		lines.push({
			operation: "set_fallback",
			transactionCount: 1,
			gasUnitsPerTx: DEPLOYMENT_GAS_PROFILE.setFallback,
		});
		transactionCount += 1;
		totalGasUnits += DEPLOYMENT_GAS_PROFILE.setFallback;
	}

	if (includeDomainBinding) {
		lines.push({
			operation: "domain_bind",
			transactionCount: 1,
			gasUnitsPerTx: DEPLOYMENT_GAS_PROFILE.domainBind,
		});
		transactionCount += 1;
		totalGasUnits += DEPLOYMENT_GAS_PROFILE.domainBind;
	}

	return {
		containerPolicy: input.containerPolicy,
		tapeBindOnly: false,
		lines,
		transactionCount,
		totalGasUnits,
		protocolFeeWei,
		fileCount: input.files.length,
		artifactSource: input.artifactSource ?? "provided",
	};
}