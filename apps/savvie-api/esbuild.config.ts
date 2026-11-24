import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import alias from "esbuild-plugin-alias";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, "server");
const savvieRoot = path.resolve(__dirname, "../savvie");

await build({
	entryPoints: ["src/index.ts"],
	outdir: "dist",
	bundle: true,
	minify: false,
	platform: "node",
	target: "node20",
	format: "esm",
	packages: "external",
	sourcemap: true,
	plugins: [
		alias({
			"@savvie/server": path.join(serverRoot, "index.ts"),
			"@/server": serverRoot,
			"@/lib": path.join(savvieRoot, "lib"),
			"@/utils": path.join(savvieRoot, "utils"),
			"@/templates": path.join(savvieRoot, "templates"),
		}),
	],
}).then(() => {
	console.log("savvie-api build ok → dist/");
});