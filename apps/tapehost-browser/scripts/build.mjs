#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureTapeKitVendor } from "./ensure-tapekit.mjs";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const repoRoot = path.resolve(rootDir, "../..");
const dist = path.join(rootDir, "dist");

const copyDir = (from, to) => {
	if (!fs.existsSync(from)) {
		throw new Error(`build: missing ${from}`);
	}
	fs.mkdirSync(path.dirname(to), { recursive: true });
	fs.cpSync(from, to, { recursive: true });
};

const copyFile = (from, to) => {
	if (!fs.existsSync(from)) {
		throw new Error(`build: missing ${from}`);
	}
	fs.mkdirSync(path.dirname(to), { recursive: true });
	fs.copyFileSync(from, to);
};

if (fs.existsSync(dist)) {
	fs.rmSync(dist, { recursive: true });
}
fs.mkdirSync(dist, { recursive: true });

ensureTapeKitVendor();

copyDir(
	path.join(repoRoot, "apps/deweb-viewer/web"),
	path.join(dist, "apps/deweb-viewer/web"),
);
copyDir(
	path.join(repoRoot, "apps/deweb-viewer/config"),
	path.join(dist, "apps/deweb-viewer/config"),
);
copyDir(
	path.join(repoRoot, "apps/testnet-contracts/config"),
	path.join(dist, "apps/testnet-contracts/config"),
);
copyFile(
	path.join(repoRoot, "config/addresses.mainnet-fork.json"),
	path.join(dist, "config/addresses.mainnet-fork.json"),
);
copyDir(
	path.join(repoRoot, "vendor/TapeKit/kernel/src"),
	path.join(dist, "vendor/TapeKit/kernel/src"),
);

console.log("tapehost-browser: dist ready");