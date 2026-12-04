import type { RouterInputs, RouterOutputs } from "@/utils/api";

export type GasPreflightAck = NonNullable<
	RouterInputs["application"]["redeploy"]["gasPreflightAck"]
>;

export type DeploymentGasPreflightResult =
	RouterOutputs["deploymentGas"]["preflight"];

export function gasPreflightAckFromResult(
	result: DeploymentGasPreflightResult,
	opts: { proceedDespiteLowBalance: boolean },
): GasPreflightAck {
	return {
		estimateDigest: result.estimate.estimateDigest,
		proceedDespiteLowBalance: opts.proceedDespiteLowBalance,
	};
}

export function shouldBlockDeployWithoutAck(
	result: DeploymentGasPreflightResult,
): boolean {
	if (result.estimate.status === "unavailable") {
		return true;
	}
	return result.requiresAcknowledgement === true;
}