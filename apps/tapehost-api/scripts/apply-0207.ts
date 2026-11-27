import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import postgres from "postgres";
import { resolveDrizzleDatabaseUrl } from "../server/db/drizzle-url.js";

const root = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.join(root, "..", ".env") });

const url = resolveDrizzleDatabaseUrl(process.env.DATABASE_URL ?? "");
const sql = postgres(url, { max: 1, ssl: "require" });

const migrationPath = path.join(
	root,
	"..",
	"drizzle",
	"0207_deployment_deweb_publish.sql",
);
const raw = readFileSync(migrationPath, "utf8");
const statements = raw
	.split("--> statement-breakpoint")
	.map((s) => s.trim())
	.filter(Boolean);

try {
	for (const statement of statements) {
		await sql.unsafe(statement);
		console.log("ok:", statement.split("\n")[0].slice(0, 80));
	}
	console.log("0207 applied");
} catch (error) {
	console.error(error);
	process.exitCode = 1;
} finally {
	await sql.end();
}