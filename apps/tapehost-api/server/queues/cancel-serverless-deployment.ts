import fs from "node:fs/promises";
import { db } from "@tapehost/server/db";
import { deploymentQueue, deployments } from "@tapehost/server/db/schema";
import { updateApplicationStatus } from "@tapehost/server/services/application";
import { findDeploymentById } from "@tapehost/server/services/deployment";
import { and, eq, inArray, or } from "drizzle-orm";
import { killDeploymentChildren } from "./deployment-child-registry";
import { nudgeDeploymentWorker } from "./nudge-deployment-worker";
import { queuePartitionKey } from "./postgres-deployment-queue";
import type { DeploymentJob } from "./queue-types";

const terminalDeployStatuses = ["queued", "running"] as const;

export const cancelServerlessDeployment = async (
	deploymentId: string,
	reason = "Cancelled by user",
) => {
	killDeploymentChildren(deploymentId);

	const deployment = await findDeploymentById(deploymentId);
	if (
		!deployment ||
		!terminalDeployStatuses.includes(
			deployment.status as (typeof terminalDeployStatuses)[number],
		)
	) {
		return false;
	}

	const finishedAt = new Date().toISOString();
	await db
		.update(deployments)
		.set({
			status: "cancelled",
			finishedAt,
			errorMessage: reason,
			pid: null,
		})
		.where(eq(deployments.deploymentId, deploymentId));

	await db
		.update(deploymentQueue)
		.set({
			status: "failed",
			lastError: reason,
			leaseExpiresAt: null,
			workerId: null,
			claimedAt: null,
		})
		.where(
			and(
				eq(deploymentQueue.deploymentId, deploymentId),
				inArray(deploymentQueue.status, ["queued", "claimed"]),
			),
		);

	if (deployment.applicationId) {
		await updateApplicationStatus(deployment.applicationId, "idle");
	}

	void nudgeDeploymentWorker();

	if (deployment.logPath) {
		try {
			await fs.appendFile(
				deployment.logPath,
				`\n--- deployment cancelled ---\n${reason}\n`,
				"utf8",
			);
		} catch {
			// ignore
		}
	}

	return true;
};

export const cancelServerlessDeploymentsForApplication = async (
	applicationId: string,
	reason = "Cancelled by user",
) => {
	const partitionKey = queuePartitionKey({
		applicationType: "application",
		applicationId,
		type: "deploy",
		titleLog: "",
		descriptionLog: "",
	} as DeploymentJob);

	const queueRows = await db
		.select({ deploymentId: deploymentQueue.deploymentId })
		.from(deploymentQueue)
		.where(
			and(
				eq(deploymentQueue.partitionKey, partitionKey),
				inArray(deploymentQueue.status, ["queued", "claimed"]),
			),
		);

	const activeDeployments = await db
		.select({ deploymentId: deployments.deploymentId })
		.from(deployments)
		.where(
			and(
				eq(deployments.applicationId, applicationId),
				or(
					eq(deployments.status, "queued"),
					eq(deployments.status, "running"),
				),
			),
		);

	const ids = new Set<string>();
	for (const r of queueRows) ids.add(r.deploymentId);
	for (const r of activeDeployments) ids.add(r.deploymentId);

	let cancelled = 0;
	for (const deploymentId of ids) {
		if (await cancelServerlessDeployment(deploymentId, reason)) {
			cancelled++;
		}
	}
	return cancelled;
};