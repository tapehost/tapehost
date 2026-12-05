#!/usr/bin/env node
/**
 * Fail if legacy production hostnames appear in the repo.
 * sync with config/tapehost-production-origins.json — tapehost.com subdomains only.
 */
import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const FORBIDDEN = ["testnet.tapehost.com", "app.tapehost.com"];

let failed = false;

for (const pattern of FORBIDDEN) {
	let out = "";
	try {
		out = execSync(
			`rg -F ${JSON.stringify(pattern)} --glob '!**/dist/**' --glob '!**/*.map' --glob '!node_modules/**' --glob '!scripts/guard-production-hosts.mjs' .`,
			{ cwd: root, encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
		);
	} catch (e) {
		if (e.status === 1) {
			continue;
		}
		throw e;
	}
	const lines = out.trim().split("\n").filter(Boolean);
	if (lines.length > 0) {
		failed = true;
		console.error(`Forbidden hostname "${pattern}" found:\n${lines.join("\n")}\n`);
	}
}

if (failed) {
	console.error(
		"Set production hosts in config/tapehost-production-origins.json and app constants.",
	);
	process.exit(1);
}

console.log("guard-production-hosts: ok");