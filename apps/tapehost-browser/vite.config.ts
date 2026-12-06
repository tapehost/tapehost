import fs from "node:fs";
import path from "node:path";
import type { Connect } from "vite";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import { applyTapeKitPatches } from "./scripts/ensure-tapekit.mjs";

const rootDir = path.resolve(import.meta.dirname);
const repoRoot = path.resolve(rootDir, "../..");

const TAPE_LINK_PATH = /^\/[0-9]+(?:\.[0-9]+)+\.tape(?:\/.*)?$/i;
const TAPE_CONTAINER_PATH = /^\/0x[0-9a-fA-F]{40}(?:\/.*)?$/;
const TESTNET_TAPE_LINK_PATH =
	/^\/testnet\/[0-9]+(?:\.[0-9]+)+\.tape(?:\/.*)?$/i;
const TESTNET_TAPE_CONTAINER_PATH =
	/^\/testnet\/0x[0-9a-fA-F]{40}(?:\/.*)?$/;

const viewerHtmlPath = () =>
	path.join(
		repoRoot,
		"apps/deweb-viewer/web/testnet-viewer/index.html",
	);

const serveViewerShell = (
	req: Connect.IncomingMessage,
	res: Connect.ServerResponse,
	next: Connect.NextFunction,
) => {
	const url = req.url?.split("?")[0] ?? "";
	const isTestnetHome = url === "/testnet" || url === "/testnet/";
	const isMainnetHome = url === "/mainnet" || url === "/mainnet/";
	const isTapeRoute =
		TAPE_LINK_PATH.test(url) ||
		TAPE_CONTAINER_PATH.test(url) ||
		TESTNET_TAPE_LINK_PATH.test(url) ||
		TESTNET_TAPE_CONTAINER_PATH.test(url);
	if (!isTestnetHome && !isMainnetHome && !isTapeRoute) {
		next();
		return;
	}
	const html = viewerHtmlPath();
	if (!fs.existsSync(html)) {
		next();
		return;
	}
	res.statusCode = 200;
	res.setHeader("Content-Type", "text/html; charset=utf-8");
	fs.createReadStream(html).pipe(res);
};

const tapeKitPatches = (): Plugin => ({
	name: "tapekit-patches",
	configureServer() {
		applyTapeKitPatches();
	},
	configurePreviewServer() {
		applyTapeKitPatches();
	},
});

const tapeViewerRoutes = (): Plugin => ({
	name: "tape-viewer-routes",
	configureServer(server) {
		server.middlewares.use(serveViewerShell);
	},
	configurePreviewServer(server) {
		server.middlewares.use(serveViewerShell);
	},
});

const staticPrefixes = [
	"/apps/deweb-viewer",
	"/apps/testnet-contracts/config",
	"/config",
	"/vendor/TapeKit",
];

const tapeViewerStatic = (root: string): Plugin => ({
	name: "tape-viewer-static",
	configureServer(server) {
		server.middlewares.use(staticMiddleware(root));
	},
	configurePreviewServer(server) {
		server.middlewares.use(staticMiddleware(root));
	},
});

const staticMiddleware =
	(root: string) =>
	(
		req: Connect.IncomingMessage,
		res: Connect.ServerResponse,
		next: Connect.NextFunction,
	) => {
		const url = req.url?.split("?")[0] ?? "";
		const match = staticPrefixes.find(
			(p) => url === p || url.startsWith(`${p}/`),
		);
		if (!match) {
			next();
			return;
		}
		const filePath = path.join(root, url.replace(/^\//, ""));
		if (
			!filePath.startsWith(root) ||
			!fs.existsSync(filePath) ||
			fs.statSync(filePath).isDirectory()
		) {
			next();
			return;
		}
		const type = filePath.endsWith(".html")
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
	};

export default defineConfig(({ command }) => {
	const staticRoot = command === "serve" ? repoRoot : path.join(rootDir, "dist");

	return {
		plugins: [tapeKitPatches(), tapeViewerRoutes(), tapeViewerStatic(staticRoot)],
		server: {
			port: Number(process.env.VITE_PORT ?? 5180),
			proxy: {
				"/testnet-rpc": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
				},
				"/mainnet-rpc": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
				},
			},
		},
		preview: {
			port: Number(process.env.VITE_PORT ?? 5180),
			proxy: {
				"/testnet-rpc": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
				},
				"/mainnet-rpc": {
					target: process.env.VITE_API_PROXY ?? "http://127.0.0.1:4000",
					changeOrigin: true,
				},
			},
		},
	};
});