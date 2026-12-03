import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const rootDir = path.resolve(__dirname);
const repoRoot = path.resolve(rootDir, "../..");
const studioRoot = path.resolve(rootDir, "../tapehost-studio");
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

const isStudioModule = (importer: string | undefined): boolean => {
	if (!importer) return false;
	const norm = importer.replaceAll("\\", "/");
	if (norm.includes("/tapehost-studio/")) return true;
	try {
		return path.resolve(importer).startsWith(`${studioRoot}${path.sep}`);
	} catch {
		return false;
	}
};

/** Resolve `@/` to tapehost-web or tapehost-studio depending on the importing file. */
const tapehostAtAlias = (): Plugin => ({
	name: "tapehost-at-alias",
	enforce: "pre",
	resolveId(source, importer) {
		if (!source.startsWith("@/")) return null;
		const base = isStudioModule(importer) ? studioRoot : rootDir;
		return resolveAtImport(base, source);
	},
});

const TAPE_LINK_PATH =
	/^\/[0-9]+(?:\.[0-9]+)+\.tape(?:\/.*)?$/i;
const TAPE_CONTAINER_PATH = /^\/0x[0-9a-fA-F]{40}(?:\/.*)?$/;
const TESTNET_TAPE_LINK_PATH =
	/^\/testnet\/[0-9]+(?:\.[0-9]+)+\.tape(?:\/.*)?$/i;
const TESTNET_TAPE_CONTAINER_PATH =
	/^\/testnet\/0x[0-9a-fA-F]{40}(?:\/.*)?$/;

/** Tape viewer: mainnet at `/{name}.tape`, testnet at `/testnet/{name}.tape`. */
const tapeLinkRoutes = (): Plugin => ({
	name: "tape-link-routes",
	configureServer(server) {
		const viewerHtml = path.join(
			repoRoot,
			"apps/deweb-viewer/web/testnet-viewer/index.html",
		);
		server.middlewares.use((req, res, next) => {
			const url = req.url?.split("?")[0] ?? "";
			if (
				!TAPE_LINK_PATH.test(url) &&
				!TAPE_CONTAINER_PATH.test(url) &&
				!TESTNET_TAPE_LINK_PATH.test(url) &&
				!TESTNET_TAPE_CONTAINER_PATH.test(url)
			) {
				next();
				return;
			}
			res.statusCode = 200;
			res.setHeader("Content-Type", "text/html; charset=utf-8");
			fs.createReadStream(viewerHtml).pipe(res);
		});
	},
});

const copyDir = (from: string, to: string) => {
	if (!fs.existsSync(from)) return;
	fs.mkdirSync(path.dirname(to), { recursive: true });
	fs.cpSync(from, to, { recursive: true });
};

/** Copy viewer + TapeKit kernel into Vite dist so Vercel static hosting can serve tape links. */
const copyViewerIntoDist = (): Plugin => ({
	name: "copy-viewer-into-dist",
	closeBundle() {
		const dist = path.join(rootDir, "dist");
		copyDir(
			path.join(repoRoot, "apps/deweb-viewer/web"),
			path.join(dist, "apps/deweb-viewer/web"),
		);
		copyDir(
			path.join(repoRoot, "apps/deweb-viewer/config"),
			path.join(dist, "apps/deweb-viewer/config"),
		);
		copyDir(
			path.join(repoRoot, "apps/testnet-contracts/config"),
			path.join(dist, "apps/testnet-contracts/config"),
		);
		copyDir(
			path.join(repoRoot, "vendor/TapeKit/kernel/src"),
			path.join(dist, "vendor/TapeKit/kernel/src"),
		);
	},
});

/** Serve Tape viewer assets from the monorepo so stack:dev needs no port 4173. */
const tapeViewerStatic = (): Plugin => ({
	name: "tape-viewer-static",
	configureServer(server) {
		const prefixes = [
			"/apps/deweb-viewer",
			"/apps/testnet-contracts/config",
			"/config",
			"/vendor/TapeKit",
		];
		server.middlewares.use((req, res, next) => {
			const url = req.url?.split("?")[0] ?? "";
			const match = prefixes.find(
				(p) => url === p || url.startsWith(`${p}/`),
			);
			if (!match) {
				next();
				return;
			}
			const filePath = path.join(repoRoot, url.replace(/^\//, ""));
			if (!filePath.startsWith(repoRoot) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
				next();
				return;
			}
			const type =
				filePath.endsWith(".html")
					? "text/html"
					: filePath.endsWith(".mjs") || filePath.endsWith(".js")
						? "text/javascript"
						: filePath.endsWith(".css")
							? "text/css"
							: filePath.endsWith(".json")
								? "application/json"
								: "application/octet-stream";
			res.setHeader("Content-Type", type);
			fs.createReadStream(filePath).pipe(res);
		});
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
			tapeLinkRoutes(),
			tapeViewerStatic(),
			copyViewerIntoDist(),
		],
		publicDir: path.join(rootDir, "public"),
		define: {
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
			"process.env.NEXT_PUBLIC_TAPEHOST_STUDIO_API_PREFIX": JSON.stringify(
				env.NEXT_PUBLIC_TAPEHOST_STUDIO_API_PREFIX ?? "/api/studio",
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
				{
					find: /^@tapehost-studio\/(.+)$/,
					replacement: `${studioRoot}/$1`,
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
				"/testnet-rpc": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
				},
				"/mainnet-rpc": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
				},
				"/tapehost-manifest": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
				},
			},
		},
	};
});