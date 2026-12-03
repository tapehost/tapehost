import { readFileSync } from "node:fs";
import { defineConfig } from "tsup";

const cliPackageVersion = JSON.parse(
	readFileSync(new URL("./package.json", import.meta.url), "utf8"),
).version as string;

export default defineConfig({
	entry: ["src/index.ts"],
	format: ["esm"],
	target: "node22",
	clean: true,
	sourcemap: true,
	define: {
		__CLI_VERSION__: JSON.stringify(cliPackageVersion),
		__TAPEHOST_DEFAULT_API_URL__: JSON.stringify(
			process.env.TAPEHOST_CLI_DEFAULT_API_URL?.trim() ||
				"https://api.testnet.tapehost.com",
		),
		__TAPEHOST_DEFAULT_WEB_URL__: JSON.stringify(
			process.env.TAPEHOST_CLI_DEFAULT_WEB_URL?.trim() ||
				"https://testnet.tapehost.com",
		),
	},
	banner: {
		js: "#!/usr/bin/env node",
	},
});