import type { FileManifest } from "./file-manifest.js";

export type SandboxFileCache = {
	files: Record<string, { content: string; lastModified: number }>;
	lastSync: number;
	sandboxId: string;
	manifest?: FileManifest;
};

export type SandboxState = {
	fileCache: SandboxFileCache | null;
};
