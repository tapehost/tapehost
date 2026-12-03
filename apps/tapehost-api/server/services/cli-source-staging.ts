import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export const cliSourceMaxBytes = () => {
	const raw = process.env.TAPEHOST_CLI_SOURCE_MAX_MB?.trim();
	const mb = raw ? Number.parseInt(raw, 10) : 200;
	if (!Number.isFinite(mb) || mb <= 0) {
		return 200 * 1024 * 1024;
	}
	return mb * 1024 * 1024;
};

export const cliSourceRoot = () => {
	const raw = process.env.TAPEHOST_CLI_SOURCE_DIR?.trim();
	if (raw) {
		return raw.replace(/\/$/, "");
	}
	return path.join(os.tmpdir(), "tapehost-cli-sources");
};

export const stagedCliZipPath = (deploymentId: string) =>
	path.join(cliSourceRoot(), `${deploymentId}.zip`);

export const stagedCliZipExists = async (deploymentId: string) => {
	try {
		await fs.access(stagedCliZipPath(deploymentId));
		return true;
	} catch {
		return false;
	}
};

export async function assertValidCliZipBuffer(data: Buffer) {
	if (data.length < 4 || !data.subarray(0, 4).equals(ZIP_MAGIC)) {
		throw new Error("Upload must be a ZIP file");
	}
	const max = cliSourceMaxBytes();
	if (data.length > max) {
		throw new Error(
			`Upload exceeds ${Math.floor(max / (1024 * 1024))} MB limit`,
		);
	}
}

export async function writeStagedCliZip(deploymentId: string, data: Buffer) {
	await assertValidCliZipBuffer(data);
	const dest = stagedCliZipPath(deploymentId);
	await fs.mkdir(path.dirname(dest), { recursive: true });
	await fs.writeFile(dest, data);
}

export async function removeStagedCliZip(deploymentId: string) {
	try {
		await fs.unlink(stagedCliZipPath(deploymentId));
	} catch {
		// ignore
	}
}