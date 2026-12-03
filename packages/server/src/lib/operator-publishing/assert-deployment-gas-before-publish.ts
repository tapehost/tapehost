import fs from "node:fs/promises";
import path from "node:path";
import { OperatorWalletCustomerService } from "../operator-wallet/customer-service";
import {
	recordDeploymentGasOutcome,
} from "./deployment-gas-record";
import { runDeploymentGasPreflight } from "./deployment-gas-preflight";

type GasPreflightAck = {
	estimateDigest: string;
	proceedDespiteLowBalance: boolean;
};

async function loadFilesFromBundleDir(
	bundleDir: string,
): Promise<{ sizeBytes: number; path?: string }[]> {
	const manifestPath = path.join(path.dirname(bundleDir), "manifest.json");
	try {
		const raw = await fs.readFile(manifestPath, "utf8");
		const parsed = JSON.parse(raw) as {
			files?: { path: string; size: number }[];
		};
		if (!parsed.files?.length) {
			return [];
		}
		return parsed.files.map((f) => ({
			path: f.path,
			sizeBytes: Number(f.size) || 0,
		}));
	} catch {
		return [];
	}
}

export async function assertDeploymentGasBeforePublish(input: {
	applicationId: string;
	projectId?: string;
	deploymentId: string;
	bundleDir: string;
	customerUserId: string;
	gasPreflightAck?: GasPreflightAck;
	networkProfile?: string | null;
}): Promise<void> {
	const customerService = new OperatorWalletCustomerService();
	const files = await loadFilesFromBundleDir(input.bundleDir);
	const preflight = await runDeploymentGasPreflight({
		applicationId: input.applicationId,
		projectId: input.projectId,
		deploymentId: input.deploymentId,
		customerUserId: input.customerUserId,
		customerService,
		files: files.length ? files : undefined,
		networkProfile: input.networkProfile,
	});

	if (preflight.estimate.status === "unavailable") {
		throw new Error(
			"deployment gas estimate unavailable; try again before publishing",
		);
	}

	if (
		preflight.warnRecommended &&
		!input.gasPreflightAck?.proceedDespiteLowBalance
	) {
		throw new Error(
			"operator OKB balance is below the recommended amount for this deployment; acknowledge the funding warning in the dashboard",
		);
	}

	if (input.gasPreflightAck?.proceedDespiteLowBalance) {
		if (
			input.gasPreflightAck.estimateDigest !==
			preflight.estimate.estimateDigest
		) {
			throw new Error(
				"gas estimate changed since you confirmed; review the funding warning again",
			);
		}
	}

	await recordDeploymentGasOutcome({
		applicationId: input.applicationId,
		deploymentId: input.deploymentId,
		customerUserId: input.customerUserId,
		phase: "pre_submit",
		estimate: preflight.estimate,
		balanceBeforeWei: preflight.balance?.balanceWei ?? null,
	});
}