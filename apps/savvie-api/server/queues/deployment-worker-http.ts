import { randomUUID } from "node:crypto";
import {
	findApplicationById,
	updateApplicationStatus,
} from "@savvie/server/services/application";
import {
	findDeploymentById,
	updateDeployment,
	updateDeploymentStatus,
	writeDeploymentErrorLog,
} from "@savvie/server/services/deployment";
import { formatDeployError } from "../utils/format-deploy-error";
import type { DewebPublishResult } from "../utils/savvie-build/types";
import { DeploymentCancelledError } from "./deployment-cancelled-error";
import {
	claimNextPostgresDeploymentJob,
	completePostgresDeploymentJob,
	failPostgresDeploymentJob,
	releaseExpiredDeploymentLeases,
} from "./postgres-deployment-queue";
import { reconcileStuckRunningDeployments } from "./reconcile-stuck-deployments";
import { buildServerlessStaticSpec } from "../utils/savvie-build/deploy-static";
import type { DeploymentJob } from "./queue-types";

const appendDeploymentLog = async (deploymentId: string, msg: string) => {
	const deployment = await findDeploymentById(deploymentId);
	if (!deployment.logPath) return;
	const fs = await import("node:fs/promises");
	await fs.appendFile(deployment.logPath, `${msg}\n`, "utf8");
};

export const claimDeploymentWorkerJob = async (workerId?: string) => {
	await releaseExpiredDeploymentLeases();
	const { reconcileOrphanedQueueRows } = await import(
		"./reconcile-queue-partitions.js"
	);
	await reconcileOrphanedQueueRows();
	await reconcileStuckRunningDeployments();
	return claimNextPostgresDeploymentJob(workerId ?? `go-worker-${randomUUID()}`);
};

/** Build plan for remote Go worker (clone on worker — returns GitHub coords only). */
export const buildPlanForRemoteWorker = async (
	job: DeploymentJob,
	deploymentId: string,
): Promise<{
	spec: ReturnType<typeof buildServerlessStaticSpec>;
	github?: {
		owner: string;
		repository: string;
		branch: string;
		githubId: string;
		buildPath: string;
		publishDirectory: string;
		enableSubmodules: boolean;
		appName: string;
	};
}> => {
	const application = await findApplicationById(job.applicationId);
	if (application.buildType !== "static") {
		throw new Error(`buildType must be static (got ${application.buildType})`);
	}
	if (application.sourceType === "github") {
		const spec = buildServerlessStaticSpec(
			application,
			deploymentId,
			"",
		);
		return {
			spec: { ...spec, sourceDirPath: undefined, workspaceRoot: "", artifactRoot: "" },
			github: {
				owner: application.owner ?? "",
				repository: application.repository ?? "",
				branch: application.branch ?? "main",
				githubId: application.githubId ?? "",
				buildPath: application.buildPath ?? "/",
				publishDirectory: application.publishDirectory ?? "",
				enableSubmodules: application.enableSubmodules ?? false,
				appName: application.appName,
			},
		};
	}
	throw new Error(
		`Remote worker supports GitHub source only (got ${application.sourceType})`,
	);
};

export const completeDeploymentWorkerJob = async (input: {
	queueId: string;
	deploymentId: string;
	applicationId: string;
	publish: DewebPublishResult;
}) => {
	await appendDeploymentLog(
		input.deploymentId,
		`Deployment complete — on-chain container ${input.publish.container} (token #${input.publish.tokenId ?? "?"})`,
	);
	await updateDeploymentStatus(input.deploymentId, "done");
	await updateApplicationStatus(input.applicationId, "done");
	try {
		const { dewebPublishSnapshot } = await import(
			"../utils/savvie-build/deweb-snapshot"
		);
		await updateDeployment(input.deploymentId, {
			dewebPublish: dewebPublishSnapshot(input.publish),
		});
	} catch {
		// metadata optional
	}
	await completePostgresDeploymentJob(input.queueId);
};

export const failDeploymentWorkerJob = async (input: {
	queueId: string;
	deploymentId: string;
	applicationId: string;
	error: unknown;
}) => {
	const deployment = await findDeploymentById(input.deploymentId);
	const current = await findDeploymentById(input.deploymentId);
	if (current?.status === "cancelled") {
		await failPostgresDeploymentJob(input.queueId, new Error("Cancelled by user"));
		return;
	}
	const errorMessage = formatDeployError(input.error);
	await appendDeploymentLog(input.deploymentId, "--- deployment failed ---");
	for (const line of errorMessage.split("\n")) {
		await appendDeploymentLog(input.deploymentId, line);
	}
	await writeDeploymentErrorLog(deployment, null, input.error);
	await updateDeploymentStatus(input.deploymentId, "error");
	await updateApplicationStatus(input.applicationId, "error");
	await failPostgresDeploymentJob(input.queueId, input.error);
};

export { DeploymentCancelledError };