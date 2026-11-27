import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const serverDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
	test: {
		include: ["server/**/*.test.ts"],
		testTimeout: 60_000,
		hookTimeout: 60_000,
	},
	resolve: {
		alias: {
			"@/server": path.join(serverDir, "server"),
			"@tapehost/server": path.join(serverDir, "server"),
			"@better-auth/core/utils/ip": path.join(
				serverDir,
				"node_modules/@better-auth/core/dist/utils/ip.mjs",
			),
		},
	},
});