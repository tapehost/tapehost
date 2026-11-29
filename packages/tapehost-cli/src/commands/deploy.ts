import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { projectDeploymentsUrl } from "../lib/dashboard-url";
import { absoluteTapeHref } from "../lib/tape-access-url";
import {
	gasPreflightAckFromResult,
	shouldBlockDeployWithoutAck,
	type DeploymentGasPreflightResult,
} from "../lib/gas-preflight";
import {
	findNewestDeploymentAfter,
	waitForDeploymentById,
} from "../lib/find-new-deployment";
import fs from "node:fs";
import { ensureProjectLink } from "../lib/ensure-project-link";
import { zipProjectDirectory } from "../lib/project-zip";
import { uploadCliSource } from "../lib/upload-cli-source";
import { createStderrStatus } from "../lib/stderr-status";
import { createTapehostClient } from "../lib/trpc";

type NetworkProfile = "operator-testnet-1952" | "operator-mainnet-fork";

export const deployCommand = defineCommand({
	meta: {
		description:
			"Deploy this directory (CLI upload or linked GitHub project)",
	},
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
		const client = createTapehostClient();
		const link = await ensureProjectLink(client);
		const application = await client.application.one.query({
			applicationId: link.applicationId,
		});
		const useCliSource = application.sourceType === "cli";
		if (useCliSource && args.prod) {
			p.cancel("CLI directory deploy is testnet-only for now. Omit --prod.");
			process.exit(1);
		}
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

		let acknowledgedLowBalance = false;
		if (shouldBlockDeployWithoutAck(preflight)) {
			const ok = await p.confirm({
				message:
					"Operator wallet balance may be low for this deploy. Continue anyway?",
			});
			if (p.isCancel(ok) || !ok) {
				p.cancel("Cancelled");
				process.exit(0);
			}
			acknowledgedLowBalance = true;
		}

		// Enqueue re-runs gas preflight; digest includes live gas price — refresh right before deploy.
		preflight = await client.deploymentGas.preflight.mutate({
			applicationId: link.applicationId,
			networkProfile,
			proceedDespiteLowBalance: acknowledgedLowBalance || undefined,
		});

		if (preflight.estimate.status === "unavailable") {
			p.cancel("Gas estimate unavailable. Try again later.");
			process.exit(1);
		}

		if (shouldBlockDeployWithoutAck(preflight) && !acknowledgedLowBalance) {
			const ok = await p.confirm({
				message:
					"Operator wallet balance may be low for this deploy. Continue anyway?",
			});
			if (p.isCancel(ok) || !ok) {
				p.cancel("Cancelled");
				process.exit(0);
			}
			acknowledgedLowBalance = true;
			preflight = await client.deploymentGas.preflight.mutate({
				applicationId: link.applicationId,
				networkProfile,
				proceedDespiteLowBalance: true,
			});
			if (preflight.estimate.status === "unavailable") {
				p.cancel("Gas estimate unavailable. Try again later.");
				process.exit(1);
			}
		}

		const gasPreflightAck = gasPreflightAckFromResult(
			preflight,
			acknowledgedLowBalance,
		);
		const useRedeploy =
			!useCliSource && before.some((d) => d.status === "done");

		p.intro(args.prod ? "Deploy (mainnet)" : "Deploy (testnet)");
		const spinner = p.spinner();
		let deploymentId: string;

		if (useCliSource) {
			spinner.start("Reserving deployment…");
			const reserved = await client.application.reserveCliDeploy.mutate({
				applicationId: link.applicationId,
				networkProfile,
				gasPreflightAck,
			});
			deploymentId = reserved.deploymentId;
			spinner.stop("Packing source…");
			const packSpinner = p.spinner();
			packSpinner.start("Creating zip…");
			const zipPath = await zipProjectDirectory();
			try {
				packSpinner.stop("Uploading…");
				const uploadSpinner = p.spinner();
				uploadSpinner.start("Uploading source…");
				await uploadCliSource(deploymentId, zipPath);
				uploadSpinner.stop("Queueing build…");
				await client.application.commitCliDeploy.mutate({
					applicationId: link.applicationId,
					deploymentId,
					gasPreflightAck,
					networkProfile,
				});
			} finally {
				fs.unlink(zipPath, () => undefined);
			}
		} else {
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
			spinner.stop("Deployment queued");
			deploymentId = await findNewestDeploymentAfter(
				client,
				link.applicationId,
				previousTopId,
			);
		}

		p.log.success("Deployment queued");
		const dash = projectDeploymentsUrl(link.projectId);
		p.log.info(`Dashboard: ${dash}`);
		p.log.info(`Deployment: ${deploymentId}`);
		if (!args.logs) {
			p.log.message("Live logs: open the dashboard, or use `tapehost deploy --logs`.");
		}

		if (args.logs) {
			p.log.step("Build logs");
			const buildStatus = createStderrStatus("Building…");
			buildStatus.start();
			let result: Awaited<ReturnType<typeof waitForDeploymentById>>;
			try {
				result = await waitForDeploymentById(
					client,
					deploymentId,
					link.applicationId,
					{
						showLogs: true,
						onLogLine: (line) => {
							buildStatus.setLabel("Building…");
							buildStatus.beforeLogLine();
							process.stdout.write(`${line}\n`);
							buildStatus.afterLogLine();
						},
						onAuthBlip: () => buildStatus.setLabel("Building… (reconnecting)"),
					},
				);
			} finally {
				buildStatus.stop();
			}
			if (result.status === "done") {
				p.log.success("Deployment complete");
			} else {
				p.log.warn(`Deployment ${result.status}`);
			}
			finishDeploy(
				link.projectId,
				deploymentId,
				networkProfile,
				result.status,
				{ skipIds: true },
			);
			if (result.status === "error") {
				p.cancel(result.errorMessage || "Deployment failed");
				process.exit(1);
			}
			return;
		}

		const waitSpinner = p.spinner();
		waitSpinner.start("Waiting for completion…");
		const result = await waitForDeploymentById(
			client,
			deploymentId,
			link.applicationId,
			{},
		);
		waitSpinner.stop(
			result.status === "done"
				? "Deployment complete"
				: `Deployment ${result.status}`,
		);
		await finishDeploy(
			link.projectId,
			deploymentId,
			networkProfile,
			result.status,
			{ skipIds: true },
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
	opts?: { skipIds?: boolean },
) {
	const client = createTapehostClient();
	if (!opts?.skipIds) {
		p.log.info(`Dashboard: ${projectDeploymentsUrl(projectId)}`);
		p.log.info(`Deployment: ${deploymentId}`);
	}
	p.log.info(`Network: ${networkProfile}`);
	p.log.info(`Status: ${status}`);
	if (status === "done") {
		try {
			const access = await client.deployment.tapeAccess.query({ deploymentId });
			const tapeLink = absoluteTapeHref(access?.tapeUrl);
			const viewerLink = absoluteTapeHref(access?.containerViewerUrl);
			if (tapeLink) {
				p.log.success(`Tape URL: ${tapeLink}`);
			} else if (viewerLink) {
				p.log.success(`Viewer: ${viewerLink}`);
			}
		} catch {
			// optional
		}
	}
	p.outro("");
}