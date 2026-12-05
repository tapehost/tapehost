#!/usr/bin/env node
/** Assert Vercel rewrite targets match @tapehost/urls API origin (packages/urls/origins.json). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { api } = JSON.parse(
	readFileSync(path.join(root, "packages/urls/origins.json"), "utf8"),
);

function readJson(rel) {
	return JSON.parse(readFileSync(path.join(root, rel), "utf8"));
}

function destinations(config) {
	const rewrites = config.rewrites ?? [];
	return rewrites
		.map((r) => r.destination)
		.filter((d) => typeof d === "string" && d.startsWith("http"));
}

let failed = false;

for (const rel of [
	"apps/tapehost-web/vercel.json",
	"apps/tapehost-browser/vercel.json",
]) {
	const config = readJson(rel);
	for (const dest of destinations(config)) {
		if (!dest.startsWith(api)) {
			failed = true;
			console.error(`${rel}: destination must use ${api}, got ${dest}`);
		}
	}
}

if (failed) {
	process.exit(1);
}

console.log("verify-vercel-rewrites: ok");