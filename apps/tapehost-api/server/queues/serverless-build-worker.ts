import { randomUUID } from "node:crypto";
import { executeServerlessStaticBuildForDeployment } from "@tapehost/server/services/application";
import {
	claimNextPostgresDeploymentJob,
	completePostgresDeploymentJob,
	failPostgresDeploymentJob,
	releaseExpiredDeploymentLeases,
} from "./postgres-deployment-queue";
import { DeploymentCancelledError } from "./deployment-cancelled-error";
import { reconcileOrphanedQueueRows } from "./reconcile-queue-partitions";
import { reconcileStuckRunningDeployments } from "./reconcile-stuck-deployments";
import type { DeploymentJob } from "./queue-types";

const runOneServerlessJob = async (
	queueId: string,
	deploymentId: string,
	job: DeploymentJob,
): Promise<void> => {
	if (job.applicationType !== "application") {
		throw new Error(
			`Serverless worker supports application builds only (got ${job.applicationType})`,
		);
	}
	if (job.type !== "deploy" && job.type !== "redeploy") {
		throw new Error(`Unsupported job type ${job.type}`);
	}
	await executeServerlessStaticBuildForDeployment({
		applicationId: job.applicationId,
		deploymentId,
		queueId,
		titleLog: job.titleLog,
		descriptionLog: job.descriptionLog,
		gasPreflightAck:
			job.applicationType === "application"
				? job.gasPreflightAck
				: undefined,
		networkProfile:
			job.applicationType === "application" ? job.networkProfile : undefined,
		job,
	});
};

export const runDeploymentWorkerOnce = async (
	workerId = `worker-${randomUUID()}`,
): Promise<boolean> => {
	await releaseExpiredDeploymentLeases();
	await reconcileOrphanedQueueRows();
	await reconcileStuckRunningDeployments();
	const claimed = await claimNextPostgresDeploymentJob(workerId);
	if (!claimed) {
		return false;
	}
	try {
		await runOneServerlessJob(
			claimed.queueId,
			claimed.deploymentId,
			claimed.job,
		);
		await completePostgresDeploymentJob(claimed.queueId);
	} catch (error) {
		if (error instanceof DeploymentCancelledError) {
			await failPostgresDeploymentJob(
				claimed.queueId,
				new Error("Cancelled by user"),
			);
			return true;
		}
		console.error("serverless deployment worker:", error);
		await failPostgresDeploymentJob(claimed.queueId, error);
	}
	return true;
};

export const runDeploymentWorkerUntilIdle = async (maxJobs = 20) => {
	for (let i = 0; i < maxJobs; i++) {
		const ran = await runDeploymentWorkerOnce();
		if (!ran) {
			break;
		}
	}
};