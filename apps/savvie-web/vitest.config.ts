import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
	plugins: [react()],
	test: {
		environment: "jsdom",
		include: [
			"lib/**/*.test.ts",
			"lib/**/*.test.tsx",
			"components/**/*.test.tsx",
			"src/**/*.test.ts",
			"src/**/*.test.tsx",
		],
		setupFiles: ["./vitest.setup.ts"],
	},
	resolve: {
		alias: {
			"@": path.resolve(rootDir),
			"next/link": path.join(rootDir, "src/next-compat/link.tsx"),
			"next/router": path.join(rootDir, "src/next-compat/router.ts"),
		},
	},
});