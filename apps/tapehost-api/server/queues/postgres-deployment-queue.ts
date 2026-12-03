import { db } from "@tapehost/server/db";
import {
	deploymentQueue,
	deployments,
} from "@tapehost/server/db/schema";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { DeploymentJob } from "./queue-types";
import { createQueuedDeployment } from "../services/deployment";
import { nudgeDeploymentWorker } from "./nudge-deployment-worker";

const LEASE_MS = 30 * 60 * 1000;

export const queuePartitionKey = (job: DeploymentJob): string =>
	`project:${job.projectId}`;

export const enqueuePostgresDeploymentJob = async (
	job: DeploymentJob,
	opts?: { deploymentId: string },
) => {
	const deployment = opts?.deploymentId
		? { deploymentId: opts.deploymentId }
		: await createQueuedDeployment({
				projectId: job.projectId,
				title: job.titleLog,
				description: job.descriptionLog,
				targetNetworkProfile: job.networkProfile,
			});

	const payload = JSON.stringify(job);
	await db.insert(deploymentQueue).values({
		payload,
		deploymentId: deployment.deploymentId,
		partitionKey: queuePartitionKey(job),
		status: "queued",
	});

	void nudgeDeploymentWorker();
	return { deploymentId: deployment.deploymentId };
};

export type ClaimedQueueJob = {
	queueId: string;
	deploymentId: string;
	job: DeploymentJob;
	/** Attempt count after this claim (matches deployment_queue.attempt). */
	attempt: number;
};

/** One queued job; skips rows if another job for the same partition is claimed. */
export const claimNextPostgresDeploymentJob = async (
	workerId: string,
): Promise<ClaimedQueueJob | null> => {
	return db.transaction(async (tx) => {
		const waiting = await tx
			.select()
			.from(deploymentQueue)
			.where(eq(deploymentQueue.status, "queued"))
			.orderBy(asc(deploymentQueue.createdAt))
			.limit(50)
			.for("update", { skipLocked: true });

		const activePartitions = new Set(
			(
				await tx
					.select({ partitionKey: deploymentQueue.partitionKey })
					.from(deploymentQueue)
					.where(eq(deploymentQueue.status, "claimed"))
			).map((r) => r.partitionKey),
		);

		const waitingIds = waiting.map((w) => w.deploymentId);
		const deployStatus = new Map<string, string>();
		if (waitingIds.length > 0) {
			for (const r of await tx
				.select({
					deploymentId: deployments.deploymentId,
					status: deployments.status,
				})
				.from(deployments)
				.where(inArray(deployments.deploymentId, waitingIds))) {
				deployStatus.set(r.deploymentId, r.status);
			}
		}

		const row = waiting.find(
			(w) =>
				!activePartitions.has(w.partitionKey) &&
				deployStatus.get(w.deploymentId) === "queued",
		);
		if (!row) {
			return null;
		}

		const now = new Date();
		const leaseUntil = new Date(now.getTime() + LEASE_MS).toISOString();
		const claimedAt = now.toISOString();

		await tx
			.update(deploymentQueue)
			.set({
				status: "claimed",
				claimedAt,
				leaseExpiresAt: leaseUntil,
				workerId,
				attempt: row.attempt + 1,
			})
			.where(eq(deploymentQueue.queueId, row.queueId));

		await tx
			.update(deployments)
			.set({
				status: "running",
				startedAt: claimedAt,
			})
			.where(eq(deployments.deploymentId, row.deploymentId));

		let job: DeploymentJob;
		try {
			job = JSON.parse(row.payload) as DeploymentJob;
		} catch {
			await tx
				.update(deploymentQueue)
				.set({
					status: "failed",
					lastError: "invalid payload json",
				})
				.where(eq(deploymentQueue.queueId, row.queueId));
			await tx
				.update(deployments)
				.set({
					status: "error",
					errorMessage: "invalid queue payload",
					finishedAt: claimedAt,
				})
				.where(eq(deployments.deploymentId, row.deploymentId));
			return null;
		}

		return {
			queueId: row.queueId,
			deploymentId: row.deploymentId,
			job,
			attempt: row.attempt + 1,
		};
	});
};

/** Terminal failure before/at dispatch (updates deployment row + queue). */
export const terminalPostgresDeploymentJob = async (
	queueId: string,
	deploymentId: string,
	error: unknown,
) => {
	const message = error instanceof Error ? error.message : String(error);
	const now = new Date().toISOString();
	await failPostgresDeploymentJob(queueId, error);
	const deployment = await db.query.deployments.findFirst({
		where: eq(deployments.deploymentId, deploymentId),
		columns: { projectId: true },
	});
	await db
		.update(deployments)
		.set({
			status: "error",
			errorMessage: message,
			finishedAt: now,
		})
		.where(eq(deployments.deploymentId, deploymentId));
	if (deployment?.projectId) {
		const { updateProjectStatus } = await import(
			"@tapehost/server/services/project"
		);
		await updateProjectStatus(deployment.projectId, "error");
	}
	try {
		const { appendDeploymentLogChunks } = await import("./deployment-logs.js");
		await appendDeploymentLogChunks(deploymentId, [
			"--- deployment failed (queue) ---",
			message,
		]);
	} catch {
		// optional
	}
};

export const completePostgresDeploymentJob = async (queueId: string) => {
	await db
		.update(deploymentQueue)
		.set({ status: "done", leaseExpiresAt: null })
		.where(eq(deploymentQueue.queueId, queueId));
};

export const failPostgresDeploymentJob = async (
	queueId: string,
	error: unknown,
) => {
	const message = error instanceof Error ? error.message : String(error);
	await db
		.update(deploymentQueue)
		.set({
			status: "failed",
			lastError: message,
			leaseExpiresAt: null,
		})
		.where(eq(deploymentQueue.queueId, queueId));
};

/** Fail stale claims and mark the deployment row terminal (worker crashed or hung). */
export const releaseExpiredDeploymentLeases = async () => {
	const now = new Date().toISOString();
	const expired = await db
		.select({
			queueId: deploymentQueue.queueId,
			deploymentId: deploymentQueue.deploymentId,
		})
		.from(deploymentQueue)
		.where(
			and(
				eq(deploymentQueue.status, "claimed"),
				sql`${deploymentQueue.leaseExpiresAt} < ${now}`,
			),
		);

	for (const row of expired) {
		await db
			.update(deployments)
			.set({
				status: "error",
				errorMessage:
					"Build worker lease expired (hung, crashed, or API restarted). Check the deployment log.",
				finishedAt: now,
			})
			.where(
				and(
					eq(deployments.deploymentId, row.deploymentId),
					eq(deployments.status, "running"),
				),
			);
		await db
			.update(deploymentQueue)
			.set({
				status: "failed",
				claimedAt: null,
				leaseExpiresAt: null,
				workerId: null,
				lastError: "lease expired",
			})
			.where(eq(deploymentQueue.queueId, row.queueId));
	}
};