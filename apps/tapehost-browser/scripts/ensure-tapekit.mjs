#!/usr/bin/env node
/**
 * Vercel often clones without submodules. Ensure vendor/TapeKit/kernel/src exists
 * before copying into dist (same layout as submodule checkout).
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const browserRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const repoRoot = path.resolve(browserRoot, "../..");
const kernelSrc = path.join(repoRoot, "vendor/TapeKit/kernel/src");
const kernelEntry = path.join(kernelSrc, "index.js");

const TAPEKIT_REMOTE = "https://github.com/TapeOutProtocol/TapeKit.git";

function kernelReady() {
	return fs.existsSync(kernelEntry);
}

function tapekitGitlink() {
	try {
		const out = execSync("git ls-tree HEAD vendor/TapeKit", {
			cwd: repoRoot,
			encoding: "utf8",
		});
		const match = out.match(/commit ([0-9a-f]{40})/i);
		return match?.[1] ?? null;
	} catch {
		return null;
	}
}

function trySubmodule() {
	try {
		execSync("git submodule update --init --depth 1 vendor/TapeKit", {
			cwd: repoRoot,
			stdio: "inherit",
		});
	} catch {
		/* shallow clone fallback below */
	}
}

const RANGE_BYTES_PATCH = path.join(
	browserRoot,
	"patches/tapekit-kernel-range-bytes.patch",
);

/** Tapehost-owned deltas until upstream TapeKit ships them (see patches/*.patch). */
export function applyTapeKitPatches() {
	if (!fs.existsSync(RANGE_BYTES_PATCH)) return;
	const kernelFile = path.join(kernelSrc, "kernel.js");
	if (!fs.existsSync(kernelFile)) return;
	if (fs.readFileSync(kernelFile, "utf8").includes("options.rangeBytes != null")) {
		return;
	}
	const tapekitRoot = path.join(repoRoot, "vendor/TapeKit");
	execSync(`git apply --whitespace=nowarn "${RANGE_BYTES_PATCH}"`, {
		cwd: tapekitRoot,
		stdio: "inherit",
	});
	console.log("tapehost-browser: applied TapeKit kernel patch (rangeBytes)");
}

function sparseCheckoutTapekit(ref) {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tapekit-vendor-"));
	try {
		execSync("git init", { cwd: tmp, stdio: "pipe" });
		execSync(`git remote add origin ${TAPEKIT_REMOTE}`, {
			cwd: tmp,
			stdio: "pipe",
		});
		execSync(`git fetch --depth 1 origin ${ref}`, {
			cwd: tmp,
			stdio: "inherit",
		});
		execSync("git checkout FETCH_HEAD", { cwd: tmp, stdio: "pipe" });
		const from = path.join(tmp, "kernel", "src");
		if (!fs.existsSync(path.join(from, "index.js"))) {
			throw new Error(`TapeKit ${ref}: kernel/src/index.js missing after checkout`);
		}
		fs.mkdirSync(path.dirname(kernelSrc), { recursive: true });
		fs.cpSync(from, kernelSrc, { recursive: true });
		console.log(`tapehost-browser: vendored TapeKit kernel @ ${ref.slice(0, 12)}…`);
	} finally {
		fs.rmSync(tmp, { recursive: true, force: true });
	}
}

export function ensureTapeKitVendor() {
	if (kernelReady()) {
		applyTapeKitPatches();
		return;
	}
	trySubmodule();
	if (kernelReady()) {
		applyTapeKitPatches();
		return;
	}
	const ref =
		process.env.TAPEKIT_VENDOR_REF?.trim() ||
		tapekitGitlink() ||
		"ebf861bced437b99f20b71deb1445340ea018206";
	sparseCheckoutTapekit(ref);
	if (!kernelReady()) {
		throw new Error("ensure TapeKit: vendor/TapeKit/kernel/src still missing");
	}
	applyTapeKitPatches();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	ensureTapeKitVendor();
}