#!/usr/bin/env node
/**
 * Local stack: tapehost-api first, wait for /health, then tapehost-web + tapehost-browser.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { waitForTapehostApi } from "./wait-for-api.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** @param {string[]} args @param {string} label */
function spawnPnpm(args, label) {
	const child = spawn("pnpm", args, {
		cwd: root,
		stdio: "inherit",
		env: process.env,
	});
	child.on("error", (err) => {
		console.error(`stack:dev: failed to start ${label}:`, err.message);
		process.exit(1);
	});
	return child;
}

const api = spawnPnpm(["--filter", "tapehost-api", "dev"], "tapehost-api");
const children = [api];

console.log("stack:dev: tapehost-api starting — waiting for GET /health…");

let shuttingDown = false;
let apiHealthy = false;

const shutdown = (signal) => {
	if (shuttingDown) return;
	shuttingDown = true;
	for (const child of children) {
		if (!child.killed) {
			child.kill(signal);
		}
	}
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

api.on("exit", (code, signal) => {
	if (shuttingDown) return;
	if (!apiHealthy) {
		console.error(
			`stack:dev: tapehost-api exited before /health was ready (${code ?? signal})`,
		);
		process.exit(code ?? 1);
	}
	if (code !== 0 && code !== null) {
		console.error(`stack:dev: tapehost-api exited (${code ?? signal})`);
		shutdown("SIGTERM");
		process.exit(code ?? 1);
	}
});

try {
	await waitForTapehostApi({
		log: (msg) => console.log(`stack:dev: ${msg.replace(/^wait-for-api: /, "")}`),
	});
	apiHealthy = true;
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	shutdown("SIGTERM");
	process.exit(1);
}

const web = spawnPnpm(["--filter", "tapehost-web", "dev"], "tapehost-web");
const browser = spawnPnpm(
	["--filter", "tapehost-browser", "dev"],
	"tapehost-browser",
);
children.push(web, browser);

const onChildExit = (label) => (code, signal) => {
	if (shuttingDown) return;
	console.error(`stack:dev: ${label} exited (${code ?? signal})`);
	shutdown("SIGTERM");
	process.exit(code ?? (signal ? 1 : 0));
};

web.on("exit", onChildExit("tapehost-web"));
browser.on("exit", onChildExit("tapehost-browser"));