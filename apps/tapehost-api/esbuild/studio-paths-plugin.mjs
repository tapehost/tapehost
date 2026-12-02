import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const studioRoot = path.resolve(__dirname, "../../tapehost-studio");

const resolveStudioFile = (relPath) => {
	const base = path.join(studioRoot, relPath);
	const candidates = [
		base,
		`${base}.ts`,
		`${base}.tsx`,
		path.join(base, "index.ts"),
		path.join(base, "index.tsx"),
	];
	for (const candidate of candidates) {
		if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
			return candidate;
		}
	}
	return null;
};

/** Resolve `@/` in tapehost-studio imports when bundled into tapehost-api. */
export const studioPathsPlugin = () => ({
	name: "tapehost-studio-paths",
	setup(build) {
		build.onResolve({ filter: /^@\// }, (args) => {
			const fromStudio =
				args.importer.includes(`${path.sep}tapehost-studio${path.sep}`) ||
				args.importer.includes(`${path.sep}server${path.sep}studio${path.sep}handlers${path.sep}`);
			if (!fromStudio) {
				return null;
			}
			const rel = args.path.slice(2);
			const resolved = resolveStudioFile(rel);
			if (!resolved) {
				return null;
			}
			return { path: resolved };
		});
	},
});