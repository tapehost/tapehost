#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const studioRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(studioRoot, "dist");
const outFile = path.join(outDir, "studio-embed.css");

fs.mkdirSync(outDir, { recursive: true });

const result = spawnSync(
	"pnpm",
	[
		"exec",
		"tailwindcss",
		"-i",
		"./styles/embed.css",
		"-c",
		"./tailwind.embed.config.ts",
		"-o",
		outFile,
		"--minify",
	],
	{ cwd: studioRoot, stdio: "inherit", shell: false },
);

if (result.status !== 0) {
	process.exit(result.status ?? 1);
}

console.log("[build-embed-css]", outFile);