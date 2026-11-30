import type { AppRouter } from "@tapehost/app-router";
import type { inferRouterOutputs } from "@trpc/server";

export type DeploymentGasPreflightResult =
	inferRouterOutputs<AppRouter>["deploymentGas"]["preflight"];

export type GasPreflightAck = {
	estimateDigest: string;
	proceedDespiteLowBalance: boolean;
};

export function gasPreflightAckFromResult(
	result: DeploymentGasPreflightResult,
	proceedDespiteLowBalance: boolean,
): GasPreflightAck {
	const digest = result.estimate.estimateDigest;
	if (!digest) {
		throw new Error("Gas preflight missing estimate digest");
	}
	return {
		estimateDigest: digest,
		proceedDespiteLowBalance,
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