import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import postgres from "postgres";
import { resolveDrizzleDatabaseUrl } from "../server/db/drizzle-url.js";

const root = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(root, "..", ".env") });
const sql = postgres(resolveDrizzleDatabaseUrl(process.env.DATABASE_URL ?? ""), {
	max: 1,
	ssl: "require",
});

const appId = process.argv[2] ?? "YrxuMfvaLdYKpMXL8elgv";
const rows = await sql`
	select d."deploymentId", d.status, q.status as queue_status, q."lastError"
	from deployment d
	left join deployment_queue q on q."deploymentId" = d."deploymentId"
	where d."applicationId" = ${appId}
	order by d."createdAt" desc
	limit 5
`;
for (const r of rows) {
	console.log(
		r.deploymentId,
		"deploy",
		r.status,
		"queue",
		r.queue_status ?? "-",
		r.lastError ? `err=${String(r.lastError).slice(0, 120)}` : "",
	);
}
await sql.end();