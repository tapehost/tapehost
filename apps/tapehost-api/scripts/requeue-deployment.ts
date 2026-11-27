import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import postgres from "postgres";
import { resolveDrizzleDatabaseUrl } from "../server/db/drizzle-url.js";

const deploymentId = process.argv[2];
if (!deploymentId) {
	console.error("usage: requeue-deployment.ts <deploymentId>");
	process.exit(1);
}

const root = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(root, "..", ".env") });
const sql = postgres(resolveDrizzleDatabaseUrl(process.env.DATABASE_URL ?? ""), {
	max: 1,
	ssl: "require",
});

const [row] = await sql`
	select "logPath" from deployment where "deploymentId" = ${deploymentId}
`;
if (!row?.logPath) {
	console.error("deployment not found");
	process.exit(1);
}
await fs.mkdir(path.dirname(row.logPath), { recursive: true });
await fs.appendFile(row.logPath, "\n--- re-queued for worker ---\n");

await sql`
	update deployment
	set status = 'queued', "startedAt" = null, "finishedAt" = null, "errorMessage" = null
	where "deploymentId" = ${deploymentId}
`;
await sql`
	update deployment_queue
	set status = 'queued', "lastError" = null, "claimedAt" = null, "leaseExpiresAt" = null, "workerId" = null
	where "deploymentId" = ${deploymentId}
`;
console.log("re-queued", deploymentId);
await sql.end();