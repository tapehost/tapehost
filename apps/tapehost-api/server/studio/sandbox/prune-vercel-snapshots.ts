import { Snapshot } from "@vercel/sandbox";

const GIB = 1024 ** 3;

export const studioVercelSnapshotMaxBytes = (): number => {
	const gbRaw = process.env.STUDIO_VERCEL_SNAPSHOT_MAX_GB?.trim();
	if (gbRaw) {
		const gb = Number(gbRaw);
		if (Number.isFinite(gb) && gb > 0) {
			return Math.floor(gb * GIB);
		}
	}
	const bytesRaw = process.env.STUDIO_VERCEL_SNAPSHOT_MAX_BYTES?.trim();
	if (bytesRaw) {
		const n = Number(bytesRaw);
		if (Number.isFinite(n) && n > 0) {
			return Math.floor(n);
		}
	}
	return 13 * GIB;
};

type SnapshotRow = { id: string; sizeBytes: number; createdAt: number };

export const snapshotCreatedAtMs = (createdAt: unknown): number => {
	if (createdAt instanceof Date) {
		return createdAt.getTime();
	}
	if (typeof createdAt === "number" && Number.isFinite(createdAt)) {
		return createdAt;
	}
	if (typeof createdAt === "string" && createdAt.trim()) {
		const ms = new Date(createdAt).getTime();
		return Number.isFinite(ms) ? ms : 0;
	}
	return 0;
};

/** Oldest-first IDs to delete until total active snapshot bytes is at most `maxBytes`. */
export const pickSnapshotIdsToPrune = (
	items: SnapshotRow[],
	maxBytes: number,
): string[] => {
	const active = [...items]
		.filter((i) => i.sizeBytes > 0)
		.sort((a, b) => a.createdAt - b.createdAt);
	let total = active.reduce((sum, i) => sum + i.sizeBytes, 0);
	const ids: string[] = [];
	for (const item of active) {
		if (total <= maxBytes) {
			break;
		}
		ids.push(item.id);
		total -= item.sizeBytes;
	}
	return ids;
};

type VercelSandboxCredentials = {
	token: string;
	teamId: string;
	projectId: string;
};

const resolveExplicitCredentials = (): VercelSandboxCredentials | null => {
	const token = process.env.VERCEL_TOKEN?.trim();
	const teamId = process.env.VERCEL_TEAM_ID?.trim();
	const projectId = process.env.VERCEL_PROJECT_ID?.trim();
	if (!token || !teamId || !projectId) {
		return null;
	}
	return { token, teamId, projectId };
};

/**
 * Deletes oldest Vercel Sandbox snapshots until total stored size is under the cap.
 * Uses VERCEL_TOKEN/TEAM_ID/PROJECT_ID when set; otherwise @vercel/sandbox OIDC (Vercel runtime).
 */
export async function pruneVercelSandboxSnapshots(): Promise<{
	deleted: number;
	freedBytes: number;
}> {
	try {
		const creds = resolveExplicitCredentials();
		const maxBytes = studioVercelSnapshotMaxBytes();
		const rows: SnapshotRow[] = [];
		const listed = await Snapshot.list(creds ?? {});
		for await (const snap of listed) {
			if (snap.status !== "created") {
				continue;
			}
			const sizeBytes = snap.sizeBytes ?? 0;
			rows.push({
				id: snap.snapshotId,
				sizeBytes,
				createdAt: snapshotCreatedAtMs(snap.createdAt),
			});
		}

		const ids = pickSnapshotIdsToPrune(rows, maxBytes);
		let deleted = 0;
		let freedBytes = 0;
		const byId = new Map(rows.map((r) => [r.id, r]));
		for (const id of ids) {
			const row = byId.get(id);
			try {
				const snap = await Snapshot.get({ ...(creds ?? {}), snapshotId: id });
				await snap.delete();
				deleted += 1;
				freedBytes += row?.sizeBytes ?? 0;
			} catch (error) {
				console.warn("[studio] failed to delete snapshot", id, error);
			}
		}
		if (deleted > 0) {
			console.info(
				`[studio] pruned ${deleted} Vercel snapshot(s), ~${Math.round(freedBytes / GIB)} GiB freed (cap ${Math.round(maxBytes / GIB)} GiB)`,
			);
		}
		return { deleted, freedBytes };
	} catch (error) {
		console.warn("[studio] snapshot prune skipped:", error);
		return { deleted: 0, freedBytes: 0 };
	}
}