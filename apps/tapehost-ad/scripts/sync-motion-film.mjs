#!/usr/bin/env node
/**
 * Sync motion-film agent skills and Remotion build templates from the pnpm git dependency.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const adRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkgRoot = join(adRoot, "node_modules", "motion-film");

if (!existsSync(pkgRoot)) {
	console.warn("[sync-motion-film] motion-film not installed; run pnpm install in apps/tapehost-ad");
	process.exit(0);
}

const skillsSrc = join(pkgRoot, "skills");
const skillsDst = join(adRoot, ".agents", "skills");
mkdirSync(skillsDst, { recursive: true });
for (const name of readdirSync(skillsSrc)) {
	cpSync(join(skillsSrc, name), join(skillsDst, name), { recursive: true, force: true });
}

const tplSrc = join(pkgRoot, "skills", "motion-film-build", "templates");
const tplDst = join(adRoot, "src", "motion-film");
mkdirSync(tplDst, { recursive: true });
for (const name of readdirSync(tplSrc)) {
	if (name === "clock.ts") continue;
	cpSync(join(tplSrc, name), join(tplDst, name), { force: true });
}

writeFileSync(
	join(tplDst, "FontsGate.tsx"),
	`import type { ReactNode } from "react";

/** Tapehost ad uses system UI fonts; motion-film FontsGate is a no-op passthrough. */
export const FontsGate = ({ children }: { children: ReactNode }) => <>{children}</>;

export const measure = (
	text: string,
	size: number,
	_weight: number,
	_family: string,
	tracking = 0,
) => text.length * size * 0.52 + tracking * size * text.length;
`,
);

console.log(`[sync-motion-film] skills → ${skillsDst}`);
console.log(`[sync-motion-film] templates → ${tplDst}`);