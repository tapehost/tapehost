#!/usr/bin/env node
/**
 * Verifies Studio API paths return parseable JSON/SSE (no empty proxy bodies).
 * Usage: node scripts/studio-execution-local-e2e.mjs
 */
const api = (process.env.TAPEHOST_API_URL ?? "http://127.0.0.1:4000").replace(
	/\/$/,
	"",
);
const web = (process.env.TAPEHOST_WEB_URL ?? "http://localhost:5173").replace(
	/\/$/,
	"",
);

const parseJsonBody = async (res, label) => {
	const text = await res.text();
	if (!text.trim()) {
		throw new Error(`${label}: empty body (status ${res.status})`);
	}
	JSON.parse(text);
	return text;
};

let failed = false;

try {
	const health = await fetch(`${api}/health`);
	const healthText = await parseJsonBody(health, "GET /health");
	console.log("ok  /health", healthText.slice(0, 80));
} catch (error) {
	console.error("FAIL /health", error.message);
	failed = true;
}

try {
	const trpcUrl = `${api}/api/trpc/studio.getActiveExecution?batch=1&input=${encodeURIComponent(
		JSON.stringify({ 0: { json: { chatId: "smoke-chat" } } }),
	)}`;
	const trpc = await fetch(trpcUrl);
	await parseJsonBody(trpc, "tRPC studio.getActiveExecution");
	console.log(`ok  tRPC studio.getActiveExecution (${trpc.status})`);
} catch (error) {
	console.error("FAIL tRPC studio.getActiveExecution", error.message);
	failed = true;
}

try {
	const stream = await fetch(
		`${api}/api/studio/execution-stream?executionId=smoke-exec`,
	);
	const streamText = await stream.text();
	if (!streamText.trim()) {
		throw new Error(`empty body (status ${stream.status})`);
	}
	if (stream.status === 401) {
		JSON.parse(streamText);
		console.log("ok  execution-stream unauthenticated returns JSON 401");
	} else {
		console.log(`ok  execution-stream responded (${stream.status})`);
	}
} catch (error) {
	console.error("FAIL execution-stream", error.message);
	failed = true;
}

try {
	const webRes = await fetch(`${web}/login`);
	if (!webRes.ok) {
		throw new Error(`status ${webRes.status}`);
	}
	console.log(`ok  tapehost-web (${webRes.status})`);
} catch (error) {
	console.error("FAIL tapehost-web", error.message);
	failed = true;
}

process.exit(failed ? 1 : 0);