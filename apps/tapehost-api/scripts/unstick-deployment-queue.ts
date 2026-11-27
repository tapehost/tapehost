import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import postgres from "postgres";
import { resolveDrizzleDatabaseUrl } from "../server/db/drizzle-url.js";

const root = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(root, "..", ".env") });

const url = resolveDrizzleDatabaseUrl(process.env.DATABASE_URL ?? "");
if (!url) {
	console.error("DATABASE_URL missing");
	process.exit(1);
}

const sql = postgres(url, { max: 1, ssl: "require" });

try {
	const orphaned = await sql`
		update deployment_queue q
		set
			status = 'failed',
			"lastError" = 'deployment terminal (queue reconciled by script)',
			"leaseExpiresAt" = null,
			"workerId" = null,
			"claimedAt" = null
		from deployment d
		where q."deploymentId" = d."deploymentId"
			and q.status in ('queued', 'claimed')
			and d.status in ('cancelled', 'done', 'error')
		returning q."deploymentId", q.status as old_status, d.status as deploy_status
	`;
	console.log(`reconciled ${orphaned.length} orphaned queue row(s)`);
	for (const row of orphaned) {
		console.log(`  ${row.deploymentId} queue was ${row.old_status}, deploy ${row.deploy_status}`);
	}

	const claimed = await sql`
		select q."deploymentId", q."partitionKey", d.status
		from deployment_queue q
		join deployment d on d."deploymentId" = q."deploymentId"
		where q.status = 'claimed'
	`;
	if (claimed.length > 0) {
		console.log("still claimed (block partition until released):");
		for (const row of claimed) {
			console.log(`  ${row.deploymentId} deploy=${row.status} partition=${row.partitionKey}`);
		}
	}

	const waiting = await sql`
		select q."deploymentId", d.status, q."partitionKey", q."createdAt"
		from deployment_queue q
		join deployment d on d."deploymentId" = q."deploymentId"
		where q.status = 'queued' and d.status = 'queued'
		order by q."createdAt" asc
		limit 10
	`;
	console.log(`ready-to-claim deployments: ${waiting.length}`);
	for (const row of waiting) {
		console.log(`  ${row.deploymentId} partition=${row.partitionKey}`);
	}
} catch (error) {
	console.error(error);
	process.exitCode = 1;
} finally {
	await sql.end();
}