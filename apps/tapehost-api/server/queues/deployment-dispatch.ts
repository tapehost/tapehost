import { and, eq } from "drizzle-orm";
import { db } from "@tapehost/server/db";
import { deploymentQueue, deployments } from "@tapehost/server/db/schema";
import { requireRemoteTapehostBuildWorker } from "../runtime/serverless";
import {
	buildPlanForRemoteWorker,
	claimDeploymentWorkerJob,
} from "./deployment-worker-http";
import {
	releaseExpiredDeploymentLeases,
	terminalPostgresDeploymentJob,
} from "./postgres-deployment-queue";
import { reconcileStuckRunningDeployments } from "./reconcile-stuck-deployments";
import { appendDeploymentLogChunks } from "./deployment-logs";
import { shouldTerminalQueueFailure } from "./deployment-queue-retry";

const requeueClaim = async (
	queueId: string,
	deploymentId: string,
	message: string,
) => {
	await db
		.update(deploymentQueue)
		.set({
			status: "queued",
			claimedAt: null,
			dispatchedAt: null,
			leaseExpiresAt: null,
			workerId: null,
			lastError: message,
		})
		.where(eq(deploymentQueue.queueId, queueId));
	await db
		.update(deployments)
		.set({
			status: "queued",
			startedAt: null,
		})
		.where(
			and(
				eq(deployments.deploymentId, deploymentId),
				eq(deployments.status, "running"),
			),
		);
};

export const dispatchClaimedJobsToBuildService = async (batch = 5) => {
	requireRemoteTapehostBuildWorker();
	await releaseExpiredDeploymentLeases();
	const { reconcileOrphanedQueueRows } = await import(
		"./reconcile-queue-partitions.js"
	);
	await reconcileOrphanedQueueRows();
	await reconcileStuckRunningDeployments();

	const workerUrl = process.env.TAPEHOST_BUILD_WORKER_URL?.replace(/\/$/, "");
	const buildToken = process.env.TAPEHOST_BUILD_HTTP_TOKEN?.trim() ?? "";
	const callbackToken = process.env.DEPLOYMENT_WORKER_TOKEN?.trim() ?? "";
	const callbackBase =
		process.env.TAPEHOST_API_URL?.replace(/\/$/, "") ||
		process.env.TAPEHOST_PUBLIC_URL?.replace(/\/$/, "") ||
		"";

	let claimed = 0;
	let dispatched = 0;
	let requeued = 0;
	let failed = 0;
	const errors: string[] = [];

	for (let i = 0; i < batch; i++) {
		const job = await claimDeploymentWorkerJob(`cron-tick-${i}`);
		if (!job) break;
		claimed += 1;
		let accepted = false;
		try {
			const plan = await buildPlanForRemoteWorker(
				job.job,
				job.deploymentId,
				job.queueId,
			);
			const payload = {
				queueId: job.queueId,
				deploymentId: job.deploymentId,
				job: job.job,
				spec: plan.spec,
				github: plan.github,
				zip: plan.zip,
				operatorPublish: plan.operatorPublish,
				existingPublish: plan.existingPublish ?? null,
				callback: {
					baseUrl: callbackBase,
					token: callbackToken,
				},
			};
			const ac = new AbortController();
			const t = setTimeout(() => ac.abort(), 15_000);
			const res = await fetch(`${workerUrl}/v1/jobs`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					...(buildToken
						? { Authorization: `Bearer ${buildToken}` }
						: {}),
				},
				body: JSON.stringify(payload),
				signal: ac.signal,
			});
			clearTimeout(t);
			if (res.status !== 202 && !res.ok) {
				const text = await res.text();
				throw new Error(`build-service ${res.status}: ${text.slice(0, 400)}`);
			}
			accepted = true;
			await db
				.update(deploymentQueue)
				.set({ dispatchedAt: new Date().toISOString() })
				.where(eq(deploymentQueue.queueId, job.queueId));
			try {
				await appendDeploymentLogChunks(job.deploymentId, [
					"Dispatched to tapehost-build",
				]);
			} catch (logErr) {
				console.warn(
					`[dispatch] post-accept log append failed for ${job.deploymentId}:`,
					logErr,
				);
			}
			dispatched += 1;
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err);
			errors.push(message);
			if (!accepted) {
				if (
					shouldTerminalQueueFailure({
						message,
						attempt: job.attempt,
					})
				) {
					await terminalPostgresDeploymentJob(
						job.queueId,
						job.deploymentId,
						err instanceof Error ? err : new Error(message),
					);
					failed += 1;
				} else {
					await requeueClaim(job.queueId, job.deploymentId, message);
					requeued += 1;
				}
			}
		}
	}

	return { claimed, dispatched, requeued, failed, errors };
};
