import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const DEFAULT_IGNORE = new Set([
	".git",
	".tapehost",
	"node_modules",
	".next",
	"dist",
	".vercel",
	".cursor",
]);

function loadIgnoreExtra(cwd: string): Set<string> {
	const file = path.join(cwd, ".tapehostignore");
	if (!fs.existsSync(file)) {
		return new Set();
	}
	const lines = fs.readFileSync(file, "utf8").split("\n");
	const out = new Set<string>();
	for (const line of lines) {
		const t = line.trim();
		if (!t || t.startsWith("#")) {
			continue;
		}
		out.add(t.replace(/\/$/, ""));
	}
	return out;
}

export async function zipProjectDirectory(cwd = process.cwd()): Promise<string> {
	const ignore = new Set([...DEFAULT_IGNORE, ...loadIgnoreExtra(cwd)]);
	const tmpZip = path.join(
		os.tmpdir(),
		`tapehost-deploy-${Date.now()}.zip`,
	);
	const excludes = [...ignore].flatMap((entry) => ["-x", `${entry}/*`, entry]);
	await execFileAsync(
		"zip",
		["-r", "-q", tmpZip, ".", ...excludes],
		{ cwd, maxBuffer: 64 * 1024 * 1024 },
	);
	const stat = fs.statSync(tmpZip);
	if (stat.size === 0) {
		throw new Error("Project zip is empty");
	}
	return tmpZip;
}