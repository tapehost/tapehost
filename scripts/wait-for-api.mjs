#!/usr/bin/env node
/**
 * Poll tapehost-api until GET /health succeeds.
 * Usage: node scripts/wait-for-api.mjs
 */
import { pathToFileURL } from "node:url";

const apiBase = (process.env.TAPEHOST_API_URL ?? "http://127.0.0.1:4000").replace(
	/\/$/,
	"",
);
const healthUrl = `${apiBase}/health`;
const pollMs = Number(process.env.STACK_DEV_API_POLL_MS ?? 250);
const timeoutMs = Number(process.env.STACK_DEV_API_WAIT_MS ?? 120_000);

/**
 * @param {{ healthUrl?: string; pollMs?: number; timeoutMs?: number; log?: (msg: string) => void }} [opts]
 */
export async function waitForTapehostApi(opts = {}) {
	const url = opts.healthUrl ?? healthUrl;
	const interval = opts.pollMs ?? pollMs;
	const deadline = Date.now() + (opts.timeoutMs ?? timeoutMs);
	const log = opts.log ?? ((msg) => console.log(msg));

	while (Date.now() < deadline) {
		try {
			const res = await fetch(url);
			if (res.ok) {
				log(`wait-for-api: ok ${url}`);
				return;
			}
		} catch {
			// API not listening yet
		}
		await new Promise((resolve) => setTimeout(resolve, interval));
	}

	throw new Error(
		`wait-for-api: timed out after ${opts.timeoutMs ?? timeoutMs}ms (${url})`,
	);
}

const isMain =
	Boolean(process.argv[1]) &&
	import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
	try {
		await waitForTapehostApi();
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}