#!/usr/bin/env node
/** @deprecated Anvil local fork was removed — use public RPC verify instead. */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const target = process.env.VERIFY_TARGET?.trim() || "public";

console.log(
	"`pnpm chain` is retired (no Anvil fork). Running tapeout verify-env instead.\n",
);
const child = spawnSync(
	"go",
	["run", "-mod=mod", "./apps/shared/cmd/tapeout", "verify-env"],
	{
		cwd: root,
		stdio: "inherit",
		env: { ...process.env, VERIFY_TARGET: target },
	},
);
process.exit(child.status ?? 1);