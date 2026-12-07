#!/usr/bin/env node
import { copyFileSync, cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const adRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const webPublic = join(adRoot, "..", "tapehost-web", "public");
const dest = join(adRoot, "public");

const files = [
	"logo.svg",
	"logo-light.png",
	"tapehost_logo_white.png",
	"icon.svg",
	"og.png",
	"marketing/tapehost.svg",
	"marketing/github.svg",
	"marketing/chrome.svg",
	"marketing/xlayer.svg",
	"marketing/okx.svg",
	"marketing/tapeout.svg",
	"marketing/cli/bash.svg",
	"marketing/cli/pnpm.svg",
	"marketing/cli/npm.svg",
];

mkdirSync(join(dest, "marketing", "cli"), { recursive: true });

for (const rel of files) {
	const src = join(webPublic, rel);
	const out = join(dest, rel);
	if (!existsSync(src)) {
		throw new Error(`Missing tapehost-web asset: ${src}`);
	}
	mkdirSync(dirname(out), { recursive: true });
	copyFileSync(src, out);
}

try {
	cpSync(
		join(webPublic, "avatars"),
		join(dest, "avatars"),
		{ recursive: true },
	);
} catch {
	/* optional */
}

console.log(`[sync-assets] copied ${files.length} branding files from tapehost-web`);