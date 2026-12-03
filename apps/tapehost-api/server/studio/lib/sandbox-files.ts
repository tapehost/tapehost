import type {
	FileInfo,
	FileManifest,
	RouteInfo,
} from "../types/file-manifest.js";
import { getStudioRuntime } from "../studio-runtime.js";
import { buildComponentTree, parseJavaScriptFile } from "./file-parser.js";

const fileMarker = "\n@@@FILE ";

const extractRoutes = (files: Record<string, FileInfo>): RouteInfo[] => {
	const routes: RouteInfo[] = [];
	for (const [path, fileInfo] of Object.entries(files)) {
		if (
			fileInfo.content.includes("<Route") ||
			fileInfo.content.includes("createBrowserRouter")
		) {
			const routeMatches = fileInfo.content.matchAll(
				/path=["']([^"']+)["'].*(?:element|component)={([^}]+)}/g,
			);
			for (const [, routePath] of routeMatches) {
				routes.push({ path: routePath, component: path });
			}
		}
		if (
			fileInfo.relativePath.startsWith("pages/") ||
			fileInfo.relativePath.startsWith("src/pages/")
		) {
			routes.push({
				path:
					"/" +
					fileInfo.relativePath
						.replace(/^(src\/)?pages\//, "")
						.replace(/\.(jsx?|tsx?)$/, "")
						.replace(/index$/, ""),
				component: path,
			});
		}
	}
	return routes;
};

/** Reads the project's source files from its sandbox into the runtime file cache and returns the parsed manifest. */
export const refreshSandboxFiles = async (): Promise<FileManifest> => {
	const rt = getStudioRuntime();
	const sandbox = rt.activeSandboxProvider?.sandbox;
	if (!sandbox || !rt.sandboxData) {
		throw new Error("No active sandbox for this project");
	}

	// One call lists and prints every small source file, separated by markers.
	const result = await sandbox.runCommand({
		cmd: "find",
		args: [
			".",
			...["node_modules", ".git", "dist", "build"].flatMap((dir) => [
				"-name",
				dir,
				"-prune",
				"-o",
			]),
			"-type",
			"f",
			"-size",
			"-10k",
			"(",
			...["*.jsx", "*.js", "*.tsx", "*.ts", "*.css", "*.json"].flatMap(
				(pattern, index) => (index === 0 ? ["-name", pattern] : ["-o", "-name", pattern]),
			),
			")",
			"-exec",
			"sh",
			"-c",
			`for f; do printf '${fileMarker.replace("\n", "\\n")}%s\\n' "$f"; cat "$f"; done`,
			"sh",
			"{}",
			"+",
		],
	});
	if (result.exitCode !== 0) throw new Error("Failed to read sandbox files");

	const filesContent: Record<string, string> = {};
	for (const chunk of (await result.stdout()).split(fileMarker).slice(1)) {
		const newline = chunk.indexOf("\n");
		filesContent[chunk.slice(0, newline).replace(/^\.\//, "")] = chunk.slice(
			newline + 1,
		);
	}

	const manifest: FileManifest = {
		files: {},
		routes: [],
		componentTree: {},
		entryPoint: "",
		styleFiles: [],
		timestamp: Date.now(),
	};

	for (const [relativePath, content] of Object.entries(filesContent)) {
		const fullPath = `/${relativePath}`;
		const fileInfo: FileInfo = {
			content,
			type: "utility",
			path: fullPath,
			relativePath,
			lastModified: Date.now(),
		};

		if (/\.(jsx?|tsx?)$/.test(relativePath)) {
			Object.assign(fileInfo, parseJavaScriptFile(content, fullPath));
			if (relativePath === "src/main.jsx" || relativePath === "src/index.jsx") {
				manifest.entryPoint = fullPath;
			}
			if (relativePath === "src/App.jsx" || relativePath === "App.jsx") {
				manifest.entryPoint = manifest.entryPoint || fullPath;
			}
		}

		if (relativePath.endsWith(".css")) {
			manifest.styleFiles.push(fullPath);
			fileInfo.type = "style";
		}

		manifest.files[fullPath] = fileInfo;
	}

	manifest.componentTree = buildComponentTree(manifest.files);
	manifest.routes = extractRoutes(manifest.files);

	const now = Date.now();
	rt.sandboxState.fileCache = {
		files: Object.fromEntries(
			Object.entries(filesContent).map(([path, content]) => [
				path,
				{ content, lastModified: now },
			]),
		),
		lastSync: now,
		sandboxId: rt.sandboxData.sandboxId,
		manifest,
	};

	return manifest;
};
