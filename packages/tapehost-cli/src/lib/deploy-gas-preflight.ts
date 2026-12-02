import * as p from "@clack/prompts";
import { resolveWebUrl } from "./config";
import {
	gasPreflightAckFromResult,
	shouldBlockDeployWithoutAck,
	type DeploymentGasPreflightResult,
	type GasPreflightAck,
} from "./gas-preflight";
import {
	lowBalanceConfirmMessage,
	printDeploymentGasPreflight,
} from "./print-gas-preflight";
import type { TapehostClient } from "./trpc";
import { withSpinner } from "./with-spinner";

type NetworkProfile = "operator-testnet-1952" | "operator-mainnet-fork";

export type DeployGasPreflightOutcome = {
	preflight: DeploymentGasPreflightResult;
	gasPreflightAck: GasPreflightAck;
};

export async function runDeployGasPreflight(
	client: TapehostClient,
	input: {
		projectId: string;
		networkProfile: NetworkProfile;
		webUrl?: string;
	},
): Promise<DeployGasPreflightOutcome> {
	const operatorFundUrl = `${input.webUrl?.replace(/\/$/, "") || resolveWebUrl()}/operator`;

	let preflight: DeploymentGasPreflightResult;
	try {
		preflight = await withSpinner("Estimating gas costs…", () =>
			client.deploymentGas.preflight.mutate({
				projectId: input.projectId,
				networkProfile: input.networkProfile,
			}),
		);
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

	let acknowledgedLowBalance = false;
	if (shouldBlockDeployWithoutAck(preflight)) {
		const ok = await p.confirm({
			message: lowBalanceConfirmMessage(operatorFundUrl),
		});
		if (p.isCancel(ok) || !ok) {
			p.cancel("Cancelled");
			process.exit(0);
		}
		acknowledgedLowBalance = true;
	}

	preflight = await withSpinner("Refreshing gas estimate…", () =>
		client.deploymentGas.preflight.mutate({
			projectId: input.projectId,
			networkProfile: input.networkProfile,
			proceedDespiteLowBalance: acknowledgedLowBalance || undefined,
		}),
	);

	printDeploymentGasPreflight(preflight);

	if (preflight.estimate.status === "unavailable") {
		p.cancel("Gas estimate unavailable. Try again later.");
		process.exit(1);
	}

	if (shouldBlockDeployWithoutAck(preflight) && !acknowledgedLowBalance) {
		const ok = await p.confirm({
			message: lowBalanceConfirmMessage(operatorFundUrl),
		});
		if (p.isCancel(ok) || !ok) {
			p.cancel("Cancelled");
			process.exit(0);
		}
		acknowledgedLowBalance = true;
		preflight = await withSpinner("Refreshing gas estimate…", () =>
			client.deploymentGas.preflight.mutate({
				projectId: input.projectId,
				networkProfile: input.networkProfile,
				proceedDespiteLowBalance: true,
			}),
		);
		printDeploymentGasPreflight(preflight);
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