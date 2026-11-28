import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import alias from "esbuild-plugin-alias";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, "server");
const libRoot = path.resolve(__dirname, "lib");
const utilsRoot = path.resolve(__dirname, "utils");
const templatesRoot = path.resolve(__dirname, "templates");
const trpcOpenapiRoot = path.resolve(__dirname, "../../packages/trpc-openapi");

await build({
	entryPoints: ["src/vercel-api.ts"],
	outfile: "api/index.js",
	bundle: true,
	minify: false,
	platform: "node",
	target: "node20",
	format: "esm",
	sourcemap: false,
	external: [
		"bcrypt",
		"ssh2",
		"dockerode",
		"node-pty",
		"cpu-features",
		"bufferutil",
		"utf-8-validate",
		"sharp",
		"keccak",
	],
	logLevel: "info",
	plugins: [
		alias({
			"@tapehost/server": path.join(serverRoot, "index.ts"),
			"@tapehost/trpc-openapi": path.join(trpcOpenapiRoot, "src/index.ts"),
			"@/server": serverRoot,
			"@/lib": libRoot,
			"@/utils": utilsRoot,
			"@/templates": templatesRoot,
		}),
	],
});