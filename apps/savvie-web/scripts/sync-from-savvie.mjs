import { execSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const savvie = path.resolve(root, "../savvie");

const run = (cmd) => {
	console.log(`> ${cmd}`);
	execSync(cmd, { cwd: root, stdio: "inherit" });
};

// Direct file sync from apps/savvie — no regeneration.
run(`rsync -a --delete "${savvie}/components/" "${root}/components/"`);
run(`rsync -a --delete "${savvie}/hooks/" "${root}/hooks/"`);
run(`rsync -a --delete "${savvie}/lib/" "${root}/lib/"`);
run(`rsync -a --delete --exclude api.ts "${savvie}/utils/" "${root}/utils/"`);
run(`rsync -a --delete "${savvie}/styles/" "${root}/styles/"`);
run(`rsync -a --delete "${savvie}/public/" "${root}/public/"`);
run(`rsync -a --delete "${savvie}/server/db/validations/" "${root}/server/db/validations/"`);
run(`cp "${savvie}/components.json" "${root}/components.json"`);

run(
	`rsync -a --delete --exclude api "${savvie}/pages/" "${root}/pages-next/"`,
);

run(`node scripts/strip-next-data-fetching.mjs`);
run(`node scripts/strip-server-page-imports.mjs`);
run(`node scripts/generate-next-routes.mjs`);
run(`node scripts/patch-vite-auth-pages.mjs`);
run(`node scripts/patch-vite-onboarding-layout.mjs`);
run(`node scripts/patch-vite-globals-shell.mjs`);

console.log("Sync complete (utils/api.ts unchanged — Vite tRPC client).");