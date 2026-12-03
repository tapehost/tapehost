#!/usr/bin/env node
/**
 * Poll prod DB for new deployments + queue + dewebPublish (for live E2E validation).
 * Usage: node scripts/watch-live-deploy.mjs
 * Loads DRIZZLE_DATABASE_URL from apps/tapehost-api/.env (direct session, not pooler).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(
	path.join(__dirname, "../apps/tapehost-api/package.json"),
);
const postgres = require("postgres");
const envPath = path.join(__dirname, "../apps/tapehost-api/.env");

function loadDbUrl() {
	if (!fs.existsSync(envPath)) {
		throw new Error(`Missing ${envPath}`);
	}
	const text = fs.readFileSync(envPath, "utf8");
	for (const line of text.split("\n")) {
		const m = line.match(/^DRIZZLE_DATABASE_URL=(.+)$/);
		if (!m) continue;
		let v = m[1].trim();
		if (
			(v.startsWith("'") && v.endsWith("'")) ||
			(v.startsWith('"') && v.endsWith('"'))
		) {
			v = v.slice(1, -1);
		}
		return v;
	}
	throw new Error("DRIZZLE_DATABASE_URL not in apps/tapehost-api/.env");
}

const POLL_MS = Number(process.env.WATCH_POLL_MS || 3000);
const since = new Date().toISOString();

const SQL = `
SELECT
  d."deploymentId",
  d.status AS dep_status,
  d."targetNetworkProfile",
  d."createdAt",
  d."startedAt",
  d."finishedAt",
  d."errorMessage",
  d."dewebPublish"->>'profile' AS publish_profile,
  d."dewebPublish"->>'chainId' AS publish_chain,
  d."dewebPublish"->>'container' AS container,
  d."dewebPublish"->>'tokenId' AS token_id,
  (d."dewebPublish"->>'websitePublished')::boolean AS website_published,
  (d."dewebPublish"->>'tapeUrlReady')::boolean AS tape_url_ready,
  d."dewebPublish"->'tapeBinding'->>'bindingStatus' AS bind_status,
  jsonb_array_length(COALESCE(d."dewebPublish"->'transactionHashes', '[]'::jsonb)) AS tx_count,
  q."queueId",
  q.status AS queue_status,
  q.attempt AS queue_attempt,
  q."lastError" AS queue_error,
  q."workerId",
  q."leaseExpiresAt"
FROM deployment d
LEFT JOIN deployment_queue q ON q."deploymentId" = d."deploymentId"
WHERE d."createdAt" >= $1
ORDER BY d."createdAt" DESC
LIMIT 8;
`;

function fmtRow(r) {
	const deweb =
		r.container && r.token_id
			? `deweb container=${r.container.slice(0, 10)}… token=${r.token_id} txs=${r.tx_count} web=${r.website_published} tape=${r.tape_url_ready} bind=${r.bind_status ?? "—"}`
			: "deweb (not yet)";
	return [
		r.createdAt,
		r.deploymentId,
		`dep=${r.dep_status}`,
		r.targetNetworkProfile ?? "network?",
		`queue=${r.queue_status ?? "—"}`,
		r.queue_attempt != null ? `attempt=${r.queue_attempt}` : null,
		r.queue_error ? `qerr=${String(r.queue_error).slice(0, 120)}` : null,
		r.errorMessage ? `err=${String(r.errorMessage).slice(0, 120)}` : null,
		deweb,
	]
		.filter(Boolean)
		.join(" | ");
}

const sql = postgres(loadDbUrl(), { max: 1, idle_timeout: 20 });

console.log(
	`Watching deployments created after ${since} (poll every ${POLL_MS}ms). Trigger deploy now.\n`,
);

const seen = new Map();

const tick = async () => {
	const rows = await sql.unsafe(SQL, [since]);
	const ts = new Date().toISOString().slice(11, 19);
	if (rows.length === 0) {
		process.stdout.write(`\r[${ts}] (no new rows yet)   `);
		return;
	}
	process.stdout.write("\r" + " ".repeat(80) + "\r");
	for (const r of rows) {
		const key = `${r.deploymentId}|${r.dep_status}|${r.queue_status}|${r.tx_count}|${r.website_published}`;
		const prev = seen.get(r.deploymentId);
		if (prev === key) continue;
		seen.set(r.deploymentId, key);
		console.log(`[${ts}] ${fmtRow(r)}`);
		if (r.dep_status === "done" && r.container) {
			console.log(
				`[${ts}] ✓ SUCCESS criteria: status=done, dewebPublish present, profile=${r.publish_profile} chain=${r.publish_chain}`,
			);
		}
		if (r.dep_status === "error") {
			console.log(`[${ts}] ✗ FAILED deployment ${r.deploymentId}`);
		}
	}
};

const interval = setInterval(() => {
	tick().catch((e) => {
		console.error("poll error:", e.message);
	});
}, POLL_MS);

await tick();

process.on("SIGINT", async () => {
	clearInterval(interval);
	await sql.end();
	process.exit(0);
});