import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import alias from "esbuild-plugin-alias";
import { studioPathsPlugin } from "./esbuild/studio-paths-plugin.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, "server");
const tapehostRoot = path.resolve(__dirname, "../tapehost");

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
		studioPathsPlugin(),
		alias({
			"@tapehost/server": path.join(serverRoot, "index.ts"),
			"@/server": serverRoot,
			"@/lib": path.join(tapehostRoot, "lib"),
			"@/utils": path.join(tapehostRoot, "utils"),
			"@/templates": path.join(tapehostRoot, "templates"),
		}),
	],
}).then(() => {
	console.log("tapehost-api build ok → dist/");
});