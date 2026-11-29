#!/usr/bin/env node
import { existsSync } from "node:fs";
import { execSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = Number(process.env.ANVIL_PORT ?? 8545);

try {
	const out = execSync(`lsof -ti :${port}`, { encoding: "utf8" }).trim();
	if (out) {
		for (const pid of out.split("\n").filter(Boolean)) {
			console.log(`chain: stopping pid ${pid} on :${port}`);
			process.kill(Number(pid), "SIGTERM");
		}
	}
} catch {
	// nothing listening
}

const bin = path.join(root, "bin", "tapeout");
const useBinary = existsSync(bin);
const child = useBinary
	? spawnSync(bin, ["start-local"], { cwd: root, stdio: "inherit" })
	: spawnSync(
			"go",
			["run", "-mod=mod", "./apps/shared/cmd/tapeout", "start-local"],
			{ cwd: root, stdio: "inherit" },
		);

if (child.error) {
	console.error(child.error.message);
	process.exit(1);
}
process.exit(child.status ?? 1);