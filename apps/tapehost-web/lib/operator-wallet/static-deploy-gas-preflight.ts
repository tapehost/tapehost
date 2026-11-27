import type { RouterInputs, RouterOutputs } from "@/utils/api";

export type GasPreflightAck = NonNullable<
	RouterInputs["application"]["redeploy"]["gasPreflightAck"]
>;

export type DeploymentGasPreflightResult =
	RouterOutputs["deploymentGas"]["preflight"];

export function gasPreflightAckFromResult(
	result: DeploymentGasPreflightResult,
): GasPreflightAck {
	return {
		estimateDigest: result.estimate.estimateDigest,
		proceedDespiteLowBalance: true,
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