import { randomUUID } from "node:crypto";
import {
	findApplicationById,
	updateApplicationStatus,
} from "@tapehost/server/services/application";
import {
	findDeploymentById,
	updateDeployment,
	updateDeploymentStatus,
	writeDeploymentErrorLog,
} from "@tapehost/server/services/deployment";
import { formatDeployError } from "../utils/format-deploy-error";
import type { DewebPublishResult } from "../utils/tapehost-build/types";
import { DeploymentCancelledError } from "./deployment-cancelled-error";
import {
	claimNextPostgresDeploymentJob,
	completePostgresDeploymentJob,
	failPostgresDeploymentJob,
	releaseExpiredDeploymentLeases,
} from "./postgres-deployment-queue";
import { reconcileStuckRunningDeployments } from "./reconcile-stuck-deployments";
import { buildServerlessStaticSpec } from "../utils/tapehost-build/deploy-static";
import type { DeploymentJob } from "./queue-types";

const appendDeploymentLog = async (deploymentId: string, msg: string) => {
	const { appendDeploymentLogChunks } = await import("./deployment-logs.js");
	await appendDeploymentLogChunks(deploymentId, [msg]);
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
	queueId: string,
): Promise<{
	spec: ReturnType<typeof buildServerlessStaticSpec>;
	operatorPublish?: import("../lib/operator-publishing/resolve-publish-plan.js").OperatorDelegatedPublishPlan;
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
	existingPublish?: import("@tapehost/server/db/schema").DewebPublishSnapshot | null;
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
		const { resolveOperatorPublishPlan } = await import(
			"../lib/operator-publishing/resolve-publish-plan.js"
		);
		const operatorPublish = await resolveOperatorPublishPlan({
			applicationId: job.applicationId,
			deploymentId,
			queueId,
		});
		const existing = await findDeploymentById(deploymentId);
		return {
			spec: { ...spec, sourceDirPath: undefined, workspaceRoot: "", artifactRoot: "" },
			operatorPublish,
			existingPublish: existing.dewebPublish ?? null,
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
	if (input.publish.tapeUrlReady) {
		await appendDeploymentLog(
			input.deploymentId,
			`Tape URL ready${input.publish.tapeBinding?.tapeName ? `: ${input.publish.tapeBinding.tapeName}` : ""}`,
		);
	}
	const bindingStatus =
		input.publish.tapeBinding?.status ??
		(input.publish as { tapeBinding?: { bindingStatus?: string } }).tapeBinding
			?.bindingStatus;
	if (bindingStatus === "binding_failed") {
		await appendDeploymentLog(
			input.deploymentId,
			`Tape URL binding failed (site files are on-chain): ${input.publish.tapeBinding.error ?? "unknown"}`,
		);
	} else if (input.publish.tapeBinding?.tapeName) {
		await appendDeploymentLog(
			input.deploymentId,
			`Tape name ${input.publish.tapeBinding.tapeName} (${bindingStatus ?? "unknown"})`,
		);
	}
	await updateDeploymentStatus(input.deploymentId, "done");
	await updateApplicationStatus(input.applicationId, "done");
	try {
		const { dewebPublishSnapshot } = await import(
			"../utils/tapehost-build/deweb-snapshot"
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