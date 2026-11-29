export type GasPreflightEstimate = {
	status: string;
	estimateDigest?: string;
};

export type DeploymentGasPreflightResult = {
	estimate: GasPreflightEstimate;
	warnRecommended?: boolean;
	requiresAcknowledgement?: boolean;
};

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