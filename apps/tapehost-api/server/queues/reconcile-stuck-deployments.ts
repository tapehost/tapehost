import fs from "node:fs/promises";
import { desc, eq } from "drizzle-orm";
import { db } from "@tapehost/server/db";
import {
	deploymentLog,
	deploymentQueue,
	deployments,
} from "@tapehost/server/db/schema";
import { updateApplicationStatus } from "@tapehost/server/services/application";
import { updateDeploymentStatus } from "@tapehost/server/services/deployment";
import { updateProjectStatus } from "@tapehost/server/services/project";
import { IS_SERVERLESS } from "../runtime/serverless";
import { terminalPostgresDeploymentJob } from "./postgres-deployment-queue";

const successMarkers = [
	"Deployment complete — on-chain container",
	"publish ok",
];

const GHOST_COMPLETE_GRACE_MS = 3 * 60 * 1000;

async function lastLogLine(deploymentId: string): Promise<string | null> {
	const row = await db
		.select({ chunk: deploymentLog.chunk })
		.from(deploymentLog)
		.where(eq(deploymentLog.deploymentId, deploymentId))
		.orderBy(desc(deploymentLog.seq))
		.limit(1);
	return row[0]?.chunk?.trim() ?? null;
}

/** Serverless: worker logged "complete" but API never wrote success markers. */
async function reconcileGhostWorkerComplete(limit: number) {
	const rows = await db
		.select({
			deploymentId: deployments.deploymentId,
			projectId: deployments.projectId,
			startedAt: deployments.startedAt,
			queueId: deploymentQueue.queueId,
			queueStatus: deploymentQueue.status,
			dispatchedAt: deploymentQueue.dispatchedAt,
		})
		.from(deployments)
		.innerJoin(
			deploymentQueue,
			eq(deploymentQueue.deploymentId, deployments.deploymentId),
		)
		.where(eq(deployments.status, "running"))
		.orderBy(desc(deployments.startedAt))
		.limit(limit);

	for (const row of rows) {
		if (row.queueStatus !== "claimed" || !row.dispatchedAt) {
			continue;
		}
		const startedMs = row.startedAt ? Date.parse(row.startedAt) : 0;
		if (startedMs && Date.now() - startedMs < GHOST_COMPLETE_GRACE_MS) {
			continue;
		}
		const last = await lastLogLine(row.deploymentId);
		if (last !== "complete") {
			continue;
		}
		const chunks = await db
			.select({ chunk: deploymentLog.chunk })
			.from(deploymentLog)
			.where(eq(deploymentLog.deploymentId, row.deploymentId))
			.orderBy(desc(deploymentLog.seq))
			.limit(30);
		const text = chunks.map((c) => c.chunk).join("\n");
		if (successMarkers.some((m) => text.includes(m))) {
			continue;
		}
		const msg =
			"Build worker finished but the control plane did not accept the complete callback (check API logs and TAPEHOST_API_URL on the build worker).";
		await terminalPostgresDeploymentJob(row.queueId, row.deploymentId, new Error(msg));
		if (row.projectId) {
			await updateProjectStatus(row.projectId, "error");
		}
		console.log(
			`reconciled ghost-complete deployment ${row.deploymentId} → error`,
		);
	}
}

/** Self-hosted: deployments left `running` with success text in log files. */
async function reconcileFileLogSuccess(limit: number) {
	const rows = await db
		.select({
			deploymentId: deployments.deploymentId,
			applicationId: deployments.applicationId,
			projectId: deployments.projectId,
			logPath: deployments.logPath,
		})
		.from(deployments)
		.where(eq(deployments.status, "running"))
		.orderBy(desc(deployments.startedAt))
		.limit(limit);

	for (const row of rows) {
		if (!row.logPath?.trim()) {
			continue;
		}
		let log = "";
		try {
			log = await fs.readFile(row.logPath, "utf8");
		} catch {
			continue;
		}
		if (!successMarkers.some((m) => log.includes(m))) {
			continue;
		}
		await updateDeploymentStatus(row.deploymentId, "done");
		if (row.projectId) {
			await updateProjectStatus(row.projectId, "done");
		} else if (row.applicationId) {
			await updateApplicationStatus(row.applicationId, "done");
		}
		console.log(
			`reconciled stuck deployment ${row.deploymentId} → done (log success marker)`,
		);
	}
}

export const reconcileStuckRunningDeployments = async (limit = 10) => {
	if (IS_SERVERLESS) {
		await reconcileGhostWorkerComplete(limit);
		return;
	}
	await reconcileFileLogSuccess(limit);
};