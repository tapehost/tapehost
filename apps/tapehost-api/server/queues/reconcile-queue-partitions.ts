import { db } from "@tapehost/server/db";
import { deploymentQueue, deployments } from "@tapehost/server/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import { nudgeDeploymentWorker } from "./nudge-deployment-worker";

/** Free partition locks when deployment is terminal but queue row is still claimed/queued. */
export const reconcileOrphanedQueueRows = async (limit = 20) => {
	const stale = await db
		.select({
			queueId: deploymentQueue.queueId,
			deploymentId: deploymentQueue.deploymentId,
			queueStatus: deploymentQueue.status,
			deployStatus: deployments.status,
		})
		.from(deploymentQueue)
		.innerJoin(
			deployments,
			eq(deployments.deploymentId, deploymentQueue.deploymentId),
		)
		.where(
			and(
				inArray(deploymentQueue.status, ["queued", "claimed"]),
				inArray(deployments.status, ["cancelled", "done", "error"]),
			),
		)
		.limit(limit);

	if (stale.length === 0) {
		return 0;
	}

	const now = new Date().toISOString();
	for (const row of stale) {
		await db
			.update(deploymentQueue)
			.set({
				status: "failed",
				lastError:
					row.deployStatus === "cancelled"
						? "deployment cancelled (queue reconciled)"
						: `deployment ${row.deployStatus} (queue reconciled)`,
				leaseExpiresAt: null,
				workerId: null,
				claimedAt: null,
			})
			.where(eq(deploymentQueue.queueId, row.queueId));
		console.log(
			`reconciled queue ${row.queueId} (${row.queueStatus}) for deployment ${row.deploymentId} (${row.deployStatus})`,
		);
	}

	// Stale claimed rows with no matching deployment terminal state (cancelled queue, deployment still queued)
	const ghostClaims = await db
		.select({
			queueId: deploymentQueue.queueId,
			deploymentId: deploymentQueue.deploymentId,
		})
		.from(deploymentQueue)
		.innerJoin(
			deployments,
			eq(deployments.deploymentId, deploymentQueue.deploymentId),
		)
		.where(
			and(
				eq(deploymentQueue.status, "claimed"),
				eq(deployments.status, "queued"),
				sql`${deploymentQueue.leaseExpiresAt} < ${now}`,
			),
		)
		.limit(limit);

	for (const row of ghostClaims) {
		await db
			.update(deploymentQueue)
			.set({
				status: "queued",
				leaseExpiresAt: null,
				workerId: null,
				claimedAt: null,
				lastError: null,
			})
			.where(eq(deploymentQueue.queueId, row.queueId));
		console.log(`re-queued stale claim ${row.queueId}`);
	}

	if (stale.length > 0 || ghostClaims.length > 0) {
		void nudgeDeploymentWorker();
	}

	return stale.length + ghostClaims.length;
};