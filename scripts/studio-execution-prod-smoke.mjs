#!/usr/bin/env node
/**
 * Production smoke for Studio backend execution (read-only health + schema hint).
 *
 * Usage:
 *   TAPEHOST_API_URL=https://api.tapehost.com DEPLOYMENT_WORKER_TOKEN=... node scripts/studio-execution-prod-smoke.mjs
 *
 * With a session cookie from an authenticated Studio user, also verifies tRPC getActiveExecution exists:
 *   STUDIO_SESSION_COOKIE="..." STUDIO_PROJECT_ID=... STUDIO_CHAT_ID=... node scripts/studio-execution-prod-smoke.mjs
 */

const apiBase = (process.env.TAPEHOST_API_URL ?? "http://127.0.0.1:3000").replace(
	/\/$/,
	"",
);

const health = await fetch(`${apiBase}/health`);
if (!health.ok) {
	console.error("health check failed", health.status);
	process.exit(1);
}
const healthJson = await health.json();
console.log("health ok", healthJson);

const token = process.env.DEPLOYMENT_WORKER_TOKEN?.trim();
if (token) {
	const probe = await fetch(
		`${apiBase}/internal/studio-execution/run/smoke-probe-id`,
		{
			method: "POST",
			headers: { authorization: `Bearer ${token}` },
		},
	);
	console.log(
		"internal studio-execution route",
		probe.status,
		probe.status === 200 ? "reachable" : await probe.text(),
	);
} else {
	console.log("skip internal route probe (set DEPLOYMENT_WORKER_TOKEN)");
}

const cookie = process.env.STUDIO_SESSION_COOKIE?.trim();
const projectId = process.env.STUDIO_PROJECT_ID?.trim();
const chatId = process.env.STUDIO_CHAT_ID?.trim();
if (cookie && projectId && chatId) {
	const trpc = await fetch(
		`${apiBase}/api/trpc/studio.getActiveExecution?input=${encodeURIComponent(
			JSON.stringify({ json: { chatId } }),
		)}`,
		{ headers: { cookie } },
	);
	console.log("studio.getActiveExecution", trpc.status, await trpc.text());
} else {
	console.log(
		"optional authenticated probe: set STUDIO_SESSION_COOKIE, STUDIO_PROJECT_ID, STUDIO_CHAT_ID",
	);
}