#!/usr/bin/env node
import { spawnSync } from "node:child_process";

function run(cmd, args) {
	const r = spawnSync(cmd, args, { stdio: "inherit", shell: false });
	if (r.status !== 0) {
		process.exit(r.status ?? 1);
	}
}

console.log("=== Tapehost clean dev slate (DB) ===\n");
run("pnpm", ["db:reset"]);
run("pnpm", ["db:migrate"]);

console.log(`
=== Done: empty DB + Drizzle migrations ===

Next steps (manual — need keys / RPC):

1. pnpm db:status  → copy DATABASE_URL into apps/tapehost-api/.env
2. go run ./apps/deweb-deployer/cmd/deweb-deployer deploy-testnet
3. pnpm build:go   (if deweb-deployer changed)
4. pnpm stack:dev

See docs/DEV_CLEAN_SLATE.md
`);