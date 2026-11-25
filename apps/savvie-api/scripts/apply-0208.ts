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

const migrationPath = path.join(root, "..", "drizzle", "0208_wallet_auth.sql");
const raw = readFileSync(migrationPath, "utf8");

try {
	await sql.unsafe(raw);
	console.log("0208_wallet_auth applied");
} catch (error) {
	console.error(error);
	process.exitCode = 1;
} finally {
	await sql.end();
}