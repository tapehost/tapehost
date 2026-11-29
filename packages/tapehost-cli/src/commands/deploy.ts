import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { projectDeploymentsUrl } from "../lib/dashboard-url";
import {
	gasPreflightAckFromResult,
	shouldBlockDeployWithoutAck,
	type DeploymentGasPreflightResult,
} from "../lib/gas-preflight";
import {
	findNewestDeploymentAfter,
	waitForDeploymentById,
} from "../lib/find-new-deployment";
import { loadProjectLink } from "../lib/config";
import { createTapehostClient } from "../lib/trpc";

type NetworkProfile = "operator-testnet-1952" | "operator-mainnet-fork";

export const deployCommand = defineCommand({
	meta: { description: "Deploy linked application (GitHub source)" },
	args: {
		prod: {
			type: "boolean",
			description: "Deploy to mainnet profile",
			default: false,
		},
		logs: {
			type: "boolean",
			description: "Stream build logs in the terminal",
			default: false,
		},
	},
	async run({ args }) {
		const link = loadProjectLink();
		if (!link) {
			p.cancel("No linked project. Run `tapehost link` or `tapehost init`.");
			process.exit(1);
		}

		const client = createTapehostClient();
		const networks = await client.deployment.listDeploymentNetworks.query();
		const networkProfile: NetworkProfile = args.prod
			? "operator-mainnet-fork"
			: "operator-testnet-1952";

		const allowed = networks.some((n) => n.networkProfile === networkProfile);
		if (!allowed) {
			p.cancel(
				args.prod
					? "Mainnet deploy is not enabled on this host."
					: "Testnet deploy is not available.",
			);
			process.exit(1);
		}

		if (args.prod) {
			const ok = await p.confirm({
				message:
					"Deploy to mainnet? This can incur real OKB gas fees on X Layer.",
			});
			if (p.isCancel(ok) || !ok) {
				p.cancel("Cancelled");
				process.exit(0);
			}
		}

		const before = await client.deployment.all.query({
			applicationId: link.applicationId,
		});
		const previousTopId = before[0]?.deploymentId ?? null;

		let preflight: DeploymentGasPreflightResult | null = null;
		try {
			preflight = await client.deploymentGas.preflight.mutate({
				applicationId: link.applicationId,
				networkProfile,
			});
		} catch (error) {
			p.cancel(
				error instanceof Error ? error.message : "Gas preflight failed",
			);
			process.exit(1);
		}

		if (preflight.estimate.status === "unavailable") {
			p.cancel("Gas estimate unavailable. Try again later.");
			process.exit(1);
		}

		if (shouldBlockDeployWithoutAck(preflight)) {
			const ok = await p.confirm({
				message:
					"Operator wallet balance may be low for this deploy. Continue anyway?",
			});
			if (p.isCancel(ok) || !ok) {
				p.cancel("Cancelled");
				process.exit(0);
			}
			await client.deploymentGas.preflight.mutate({
				applicationId: link.applicationId,
				networkProfile,
				proceedDespiteLowBalance: true,
			});
		}

		const gasPreflightAck = gasPreflightAckFromResult(preflight);
		const useRedeploy = before.some((d) => d.status === "done");

		p.intro(args.prod ? "Deploy (mainnet)" : "Deploy (testnet)");
		const spinner = p.spinner();
		spinner.start("Starting deployment…");

		if (useRedeploy) {
			await client.application.redeploy.mutate({
				applicationId: link.applicationId,
				networkProfile,
				gasPreflightAck,
			});
		} else {
			await client.application.deploy.mutate({
				applicationId: link.applicationId,
				networkProfile,
				gasPreflightAck,
			});
		}

		const deploymentId = await findNewestDeploymentAfter(
			client,
			link.applicationId,
			previousTopId,
		);

		if (args.logs) {
			spinner.stop("Building…");
			const result = await waitForDeploymentById(client, deploymentId, {
				showLogs: true,
				onLogLine: (line) => process.stdout.write(`${line}\n`),
			});
			finishDeploy(link.projectId, deploymentId, networkProfile, result.status);
			if (result.status === "error") {
				p.cancel(result.errorMessage || "Deployment failed");
				process.exit(1);
			}
			return;
		}

		spinner.message("Deployment in progress…");
		const result = await waitForDeploymentById(client, deploymentId, {});
		spinner.stop(
			result.status === "done"
				? "Deployment complete"
				: `Deployment ${result.status}`,
		);
		await finishDeploy(
			link.projectId,
			deploymentId,
			networkProfile,
			result.status,
		);
		if (result.status === "error") {
			p.cancel(result.errorMessage || "Deployment failed");
			process.exit(1);
		}
	},
});

async function finishDeploy(
	projectId: string,
	deploymentId: string,
	networkProfile: NetworkProfile,
	status: string,
) {
	const client = createTapehostClient();
	const dash = projectDeploymentsUrl(projectId);
	p.log.info(`Dashboard: ${dash}`);
	p.log.info(`Deployment: ${deploymentId}`);
	p.log.info(`Network: ${networkProfile}`);
	p.log.info(`Status: ${status}`);
	if (status === "done") {
		try {
			const access = await client.deployment.tapeAccess.query({ deploymentId });
			if (access.tapeUrl) {
				p.log.success(`Tape URL: ${access.tapeUrl}`);
			} else if (access.containerViewerUrl) {
				p.log.success(`Viewer: ${access.containerViewerUrl}`);
			}
		} catch {
			// optional
		}
	}
	p.outro("");
}