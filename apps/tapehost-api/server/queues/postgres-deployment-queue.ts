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

export const queuePartitionKey = (job: DeploymentJob): string => {
	if (job.applicationType === "project") {
		return `project:${job.projectId}`;
	}
	if (job.applicationType === "compose") {
		return `compose:${job.composeId}`;
	}
	if (job.applicationType === "application-preview") {
		return `preview:${job.previewDeploymentId}`;
	}
	return `application:${job.applicationId}`;
};

export const enqueuePostgresDeploymentJob = async (
	job: DeploymentJob,
	opts?: { deploymentId: string },
) => {
	const projectId =
		job.applicationType === "project" ? job.projectId : undefined;
	const applicationId =
		job.applicationType === "application" ||
		job.applicationType === "application-preview"
			? job.applicationId
			: undefined;
	const composeId =
		job.applicationType === "compose" ? job.composeId : undefined;

	if (!projectId && !applicationId && !composeId) {
		throw new Error("enqueuePostgresDeploymentJob: missing target id");
	}

	const deployment = opts?.deploymentId
		? { deploymentId: opts.deploymentId }
		: await createQueuedDeployment({
				projectId,
				applicationId,
				composeId,
				title: job.titleLog,
				description: job.descriptionLog,
				targetNetworkProfile:
					job.applicationType === "application" ||
					job.applicationType === "project"
						? job.networkProfile
						: undefined,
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
		};
	});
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