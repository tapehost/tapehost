import fs from "node:fs/promises";
import { db } from "@tapehost/server/db";
import { deployments } from "@tapehost/server/db/schema";
import { updateApplicationStatus } from "@tapehost/server/services/application";
import { updateDeploymentStatus } from "@tapehost/server/services/deployment";
import { desc, eq } from "drizzle-orm";

const successMarkers = [
	"Deployment complete — on-chain container",
	"publish ok",
];

/** Fix deployments left `running` after the worker hung past publish (log shows success). */
export const reconcileStuckRunningDeployments = async (limit = 10) => {
	const rows = await db
		.select({
			deploymentId: deployments.deploymentId,
			applicationId: deployments.applicationId,
			logPath: deployments.logPath,
		})
		.from(deployments)
		.where(eq(deployments.status, "running"))
		.orderBy(desc(deployments.startedAt))
		.limit(limit);

	for (const row of rows) {
		if (!row.logPath || !row.applicationId) continue;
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
		await updateApplicationStatus(row.applicationId, "done");
		console.log(
			`reconciled stuck deployment ${row.deploymentId} → done (log success marker)`,
		);
	}
};