import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { DeploymentGasArtifactFile } from "./deployment-gas-plan";

type BuildManifestJson = {
	files?: { path: string; size: number }[];
	fileCount?: number;
	totalSize?: number;
};

function artifactRoots(): string[] {
	const roots: string[] = [];
	const fromEnv = process.env.TAPEHOST_BUILD_DATA_DIR?.trim();
	if (fromEnv) {
		roots.push(fromEnv);
	}
	roots.push(path.join(os.tmpdir(), "tapehost-build"));
	return roots;
}

export async function loadArtifactFilesFromDeploymentManifest(
	deploymentId: string,
): Promise<DeploymentGasArtifactFile[] | null> {
	for (const root of artifactRoots()) {
		const manifestPath = path.join(
			root,
			"artifacts",
			deploymentId,
			"manifest.json",
		);
		try {
			const raw = await fs.readFile(manifestPath, "utf8");
			const parsed = JSON.parse(raw) as BuildManifestJson;
			if (!parsed.files?.length) {
				continue;
			}
			return parsed.files.map((f) => ({
				path: f.path,
				sizeBytes: Number(f.size) || 0,
			}));
		} catch {
			// try next root
		}
	}
	return null;
}