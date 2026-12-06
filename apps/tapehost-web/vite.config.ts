import fs from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig, loadEnv } from "vite";

const rootDir = path.resolve(__dirname);
const nextCompat = path.join(rootDir, "src/next-compat");
const serverSrc = path.resolve(rootDir, "../tapehost-api/server");

const resolveAtImport = (
	baseRoot: string,
	sourcePath: string,
): string | null => {
	const rel = sourcePath.startsWith("@/") ? sourcePath.slice(2) : sourcePath;
	const candidates = [
		path.join(baseRoot, rel),
		`${path.join(baseRoot, rel)}.ts`,
		`${path.join(baseRoot, rel)}.tsx`,
		`${path.join(baseRoot, rel)}.js`,
		`${path.join(baseRoot, rel)}.jsx`,
		path.join(baseRoot, rel, "index.ts"),
		path.join(baseRoot, rel, "index.tsx"),
	];
	for (const file of candidates) {
		if (fs.existsSync(file) && fs.statSync(file).isFile()) {
			return file;
		}
	}
	return null;
};

/** Resolve `@/` imports to files under the web app root. */
const tapehostAtAlias = (): Plugin => ({
	name: "tapehost-at-alias",
	enforce: "pre",
	resolveId(source) {
		if (!source.startsWith("@/")) return null;
		return resolveAtImport(rootDir, source);
	},
});

const publicUrlHostname = (raw: string | undefined): string | null => {
	if (!raw?.trim()) return null;
	try {
		return new URL(raw.trim()).hostname;
	} catch {
		return null;
	}
};

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, rootDir, "");
	const tapehostEnv = loadEnv(mode, path.join(rootDir, "../tapehost-api"), "");

	const tunnelHost =
		publicUrlHostname(tapehostEnv.TAPEHOST_PUBLIC_URL) ??
		publicUrlHostname(env.TAPEHOST_PUBLIC_URL);
	const allowedHosts = [
		...(tunnelHost ? [tunnelHost] : []),
		".ngrok-free.app",
		".ngrok-free.dev",
		".ngrok.io",
	];

	return {
		assetsInclude: ["**/*.wasm"],
		plugins: [
			tapehostAtAlias(),
			react(),
			tailwindcss(),
		],
		publicDir: path.join(rootDir, "public"),
		define: {
			"import.meta.env.VITE_TAPE_LINK_BASE": JSON.stringify(
				env.VITE_TAPE_LINK_BASE?.trim() ??
					env.VITE_TAPE_LINK_BASE_URL?.trim() ??
					tapehostEnv.TAPEHOST_TAPE_LINK_BASE?.trim() ??
					tapehostEnv.TAPEHOST_TAPE_LINK_BASE_URL?.trim() ??
					"",
			),
			"import.meta.env.VITE_TAPEHOST_DOCS_URL": JSON.stringify(
				env.VITE_TAPEHOST_DOCS_URL?.trim() ??
					tapehostEnv.TAPEHOST_DOCS_URL?.trim() ??
					"",
			),
			"import.meta.env.VITE_TAPEHOST_PUBLIC_URL": JSON.stringify(
				env.VITE_TAPEHOST_PUBLIC_URL?.trim() ??
					env.TAPEHOST_PUBLIC_URL?.trim() ??
					tapehostEnv.TAPEHOST_PUBLIC_URL?.trim() ??
					tapehostEnv.BETTER_AUTH_URL?.trim() ??
					"",
			),
			"import.meta.env.VITE_TAPEHOST_RUNTIME": JSON.stringify(
				env.VITE_TAPEHOST_RUNTIME ?? tapehostEnv.TAPEHOST_RUNTIME ?? "",
			),
			"process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY": JSON.stringify(
				env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ??
					tapehostEnv.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ??
					"",
			),
			"process.env.NEXT_PUBLIC_METRICS_URL": JSON.stringify(
				env.NEXT_PUBLIC_METRICS_URL ?? tapehostEnv.NEXT_PUBLIC_METRICS_URL ?? "",
			),
			"process.env.NEXT_PUBLIC_METRICS_TOKEN": JSON.stringify(
				env.NEXT_PUBLIC_METRICS_TOKEN ??
					tapehostEnv.NEXT_PUBLIC_METRICS_TOKEN ??
					"my-token",
			),
		},
		resolve: {
			dedupe: ["react", "react-dom"],
			alias: [
				{
					find: "react",
					replacement: path.join(rootDir, "node_modules/react"),
				},
				{
					find: "react-dom",
					replacement: path.join(rootDir, "node_modules/react-dom"),
				},
				{
					find: "@tapehost/server/constants",
					replacement: path.join(serverSrc, "constants/index.ts"),
				},
				{
					find: /^@tapehost\/server\/(.+)$/,
					replacement: `${serverSrc}/$1.ts`,
				},
				{
					find: "@tapehost/server",
					replacement: path.join(serverSrc, "index.ts"),
				},
				{ find: "next/link", replacement: path.join(nextCompat, "link.tsx") },
				{ find: "next/router", replacement: path.join(nextCompat, "router.ts") },
				{
					find: "next/navigation",
					replacement: path.join(nextCompat, "navigation.ts"),
				},
				{ find: "next/image", replacement: path.join(nextCompat, "image.tsx") },
				{ find: "next/head", replacement: path.join(nextCompat, "head.tsx") },
				{ find: "next/dynamic", replacement: path.join(nextCompat, "dynamic.tsx") },
				{ find: "next/script", replacement: path.join(nextCompat, "script.tsx") },
				{
					find: "next/font/google",
					replacement: path.join(nextCompat, "font-google.ts"),
				},
				{ find: "next/app", replacement: path.join(nextCompat, "app.ts") },
				{
					find: "@openpanel/nextjs",
					replacement: path.join(nextCompat, "openpanel.tsx"),
				},
				{
					find: "@/server/api/root",
					replacement: path.join(serverSrc, "api/root.ts"),
				},
				{
					find: "@/server/api/app-router-type",
					replacement: path.join(serverSrc, "api/root.ts"),
				},
			],
		},
		server: {
			port: Number(process.env.VITE_PORT ?? 5173),
			allowedHosts,
			proxy: {
				"/api": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
				},
				"/drawer-logs": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
					ws: true,
				},
				"/listen-deployment": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
					ws: true,
				},
				"/docker-container-logs": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
					ws: true,
				},
				"/docker-container-terminal": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
					ws: true,
				},
				"/terminal": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
					ws: true,
				},
				"/sandbox-exec": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
					ws: true,
				},
				"/docker-stats": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
					ws: true,
				},
			},
		},
	};
});