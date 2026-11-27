import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const defaultRepoRoot = () => {
	const configured = process.env.TAPEHOST_REPO_ROOT?.trim();
	if (configured) return path.resolve(configured);
	const fromApi = path.resolve(
		path.dirname(fileURLToPath(import.meta.url)),
		"../../../../../",
	);
	return fromApi;
};

const tapehostApiRoot = () => path.join(defaultRepoRoot(), "apps/tapehost-api");

/** Env paths like `../../bin/build-runner` are relative to apps/tapehost-api; spawn cwd is repo root. */
export const resolveExistingBinary = async (
	envPath: string | undefined,
	candidatesFromRepoRoot: string[],
	label: string,
): Promise<string> => {
	const root = defaultRepoRoot();
	const toTry: string[] = [];
	const configured = envPath?.trim();
	if (configured) {
		if (path.isAbsolute(configured)) {
			toTry.push(configured);
		} else {
			toTry.push(
				path.resolve(tapehostApiRoot(), configured),
				path.resolve(root, configured),
			);
		}
	}
	for (const rel of candidatesFromRepoRoot) {
		toTry.push(path.join(root, rel));
	}
	toTry.push(path.join(process.cwd(), candidatesFromRepoRoot[0] ?? ""));
	for (const bin of candidatesFromRepoRoot) {
		toTry.push(bin);
	}
	for (const p of toTry) {
		if (!p) continue;
		const abs = path.resolve(p);
		try {
			await fs.access(abs);
			return abs;
		} catch {
			continue;
		}
	}
	throw new Error(
		`${label} not found. Run \`pnpm run build:go\` from repo root or set an absolute path.`,
	);
};