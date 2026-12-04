#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cliEntry = path.join(repoRoot, "packages/tapehost-cli/dist/index.js");
const result = spawnSync(
	process.execPath,
	[cliEntry, ...process.argv.slice(2)],
	{
		stdio: "inherit",
		env: { ...process.env, TAPEHOST_CLI_DEV: "1" },
	},
);
process.exit(result.status ?? 1);