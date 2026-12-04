import * as p from "@clack/prompts";
import { resolveWebUrl } from "./config";
import {
	gasPreflightAckFromResult,
	type DeploymentGasPreflightResult,
	type GasPreflightAck,
} from "./gas-preflight";
import {
	estimateIncludesOneTimeProvision,
	FIRST_DEPLOY_PROVISION_NOTE,
	fundedDeployConfirmMessage,
	lowBalanceConfirmMessage,
	printDeploymentGasPreflight,
} from "./print-gas-preflight";
import type { TapehostClient } from "./trpc";

export type DeployGasPreflightOutcome = {
	preflight: DeploymentGasPreflightResult;
	gasPreflightAck: GasPreflightAck;
};

export async function runDeployGasPreflight(
	client: TapehostClient,
	input: {
		projectId: string;
		networkProfile: "operator-testnet-1952";
		webUrl?: string;
	},
): Promise<DeployGasPreflightOutcome> {
	const operatorFundUrl = `${input.webUrl?.replace(/\/$/, "") || resolveWebUrl()}/operator`;

	let preflight: DeploymentGasPreflightResult;
	try {
		preflight = await client.deploymentGas.preflight.mutate({
			projectId: input.projectId,
			networkProfile: input.networkProfile,
		});
	} catch (error) {
		p.cancel(
			error instanceof Error ? error.message : "Gas preflight failed",
		);
		process.exit(1);
	}

	printDeploymentGasPreflight(preflight);

	if (preflight.estimate.status === "unavailable") {
		p.cancel("Gas estimate unavailable. Try again later.");
		process.exit(1);
	}

	const needsLowBalanceAck =
		preflight.warnBelowMinimum === true ||
		preflight.warnRecommended === true;

	const confirmMessage = needsLowBalanceAck
		? lowBalanceConfirmMessage(operatorFundUrl)
		: fundedDeployConfirmMessage();

	if (estimateIncludesOneTimeProvision(preflight.estimate)) {
		p.log.message(FIRST_DEPLOY_PROVISION_NOTE);
	}

	const ok = await p.confirm({ message: confirmMessage });
	if (p.isCancel(ok) || !ok) {
		p.cancel("Cancelled");
		process.exit(0);
	}

	const acknowledgedLowBalance = needsLowBalanceAck;
	if (acknowledgedLowBalance) {
		preflight = await client.deploymentGas.preflight.mutate({
			projectId: input.projectId,
			networkProfile: input.networkProfile,
			proceedDespiteLowBalance: true,
		});
		if (preflight.estimate.status === "unavailable") {
			p.cancel("Gas estimate unavailable. Try again later.");
			process.exit(1);
		}
	}

	return {
		preflight,
		gasPreflightAck: gasPreflightAckFromResult(
			preflight,
			acknowledgedLowBalance,
		),
	};
}