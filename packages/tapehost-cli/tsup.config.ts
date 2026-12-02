import { defineConfig } from "tsup";

export default defineConfig({
	entry: ["src/index.ts"],
	format: ["esm"],
	target: "node22",
	clean: true,
	sourcemap: true,
	define: {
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