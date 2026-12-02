import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, "..");
const studioOut = path.resolve(webRoot, "../tapehost-studio/out");
const target = path.join(webRoot, "public", "studio");

if (!fs.existsSync(studioOut)) {
	console.warn(
		"[copy-studio-static] No studio export at",
		studioOut,
		"— run pnpm --filter tapehost-studio build:static first",
	);
	process.exit(0);
}

fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.cpSync(studioOut, target, { recursive: true });
console.log("[copy-studio-static] Copied", studioOut, "→", target);