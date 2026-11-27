import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const tapehost = path.resolve(root, "../tapehost");

const run = (cmd) => {
	console.log(`> ${cmd}`);
	execSync(cmd, { cwd: root, stdio: "inherit" });
};

// Direct file sync from apps/tapehost — no regeneration.
run(`rsync -a --delete "${tapehost}/components/" "${root}/components/"`);
run(`rsync -a --delete "${tapehost}/hooks/" "${root}/hooks/"`);
run(`rsync -a --delete "${tapehost}/lib/" "${root}/lib/"`);
run(`rsync -a --delete --exclude api.ts "${tapehost}/utils/" "${root}/utils/"`);
run(`rsync -a --delete "${tapehost}/styles/" "${root}/styles/"`);
run(`rsync -a --delete "${tapehost}/public/" "${root}/public/"`);
run(`rsync -a --delete "${tapehost}/server/db/validations/" "${root}/server/db/validations/"`);
run(`cp "${tapehost}/components.json" "${root}/components.json"`);

run(
	`rsync -a --delete --exclude api "${tapehost}/pages/" "${root}/pages-next/"`,
);

run(`node scripts/strip-next-data-fetching.mjs`);
run(`node scripts/strip-server-page-imports.mjs`);
run(`node scripts/generate-next-routes.mjs`);
run(`node scripts/patch-vite-auth-pages.mjs`);
run(`node scripts/patch-vite-onboarding-layout.mjs`);
run(`node scripts/patch-vite-globals-shell.mjs`);

console.log("Sync complete (utils/api.ts unchanged — Vite tRPC client).");