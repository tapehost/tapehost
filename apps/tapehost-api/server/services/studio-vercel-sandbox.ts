import { db } from "@tapehost/server/db";
import { eq, isNotNull } from "drizzle-orm";
import { studioVercelSandbox } from "@/server/db/schema/studio-vercel-sandbox";
import { VercelProvider } from "@/server/studio/sandbox/vercel-provider";
import {
	runWithStudioActor,
	type StudioActor,
} from "@/server/studio/studio-actor";
import {
	clearStudioRuntime,
	getStudioRuntime,
} from "@/server/studio/studio-runtime";

export const getStudioSandboxRow = async (projectId: string) => {
	const [row] = await db
		.select()
		.from(studioVercelSandbox)
		.where(eq(studioVercelSandbox.projectId, projectId))
		.limit(1);
	return row ?? null;
};

export const markStudioSandboxActivity = async (projectId: string) => {
	await db
		.update(studioVercelSandbox)
		.set({ lastActivityAt: new Date() })
		.where(eq(studioVercelSandbox.projectId, projectId));
};

/** An expired Vercel sandbox still has an object in memory; a command is the only reliable check. */
const isSandboxAlive = async (provider: VercelProvider): Promise<boolean> => {
	try {
		const result = await provider.runCommand("true");
		return result.exitCode === 0;
	} catch {
		return false;
	}
};

const ensureInContext = async (actor: StudioActor) => {
	const existing = await getStudioSandboxRow(actor.projectId);
	const rt = getStudioRuntime();

	if (
		existing?.status === "running" &&
		rt.activeSandboxProvider &&
		rt.sandboxData?.sandboxId === existing.vercelSandboxId &&
		(await isSandboxAlive(rt.activeSandboxProvider))
	) {
		await markStudioSandboxActivity(actor.projectId);
		void import("@/server/studio/sandbox/prune-vercel-snapshots.js")
			.then((m) => m.pruneVercelSandboxSnapshots())
			.catch((error) =>
				console.warn("[studio] snapshot prune failed:", error),
			);
		return {
			sandboxId: existing.vercelSandboxId,
			url: existing.previewUrl,
			created: false,
			restored: false,
		};
	}

	// The previous sandbox may already have expired, so terminating it can fail harmlessly.
	await rt.activeSandboxProvider?.terminate().catch(() => {});

	const provider = new VercelProvider();
	const sandboxInfo = await provider.createSandbox(`studio-${actor.projectId}`);

	rt.activeSandboxProvider = provider;
	rt.sandboxData = { sandboxId: sandboxInfo.sandboxId, url: sandboxInfo.url };
	rt.existingFiles = new Set();
	rt.sandboxState = { fileCache: null };

	// Serverless instances don't share memory, so concurrent callers can all reach this point.
	// The sandbox is a named getOrCreate (same name for every caller), so an upsert on the
	// project's partial unique index keeps the row consistent without any in-process lock.
	await db
		.insert(studioVercelSandbox)
		.values({
			projectId: actor.projectId,
			userId: actor.userId,
			organizationId: actor.organizationId,
			vercelSandboxId: sandboxInfo.sandboxId,
			previewUrl: sandboxInfo.url,
			provider: "vercel",
			status: "running",
			lastActivityAt: new Date(),
		})
		.onConflictDoUpdate({
			target: studioVercelSandbox.projectId,
			targetWhere: isNotNull(studioVercelSandbox.projectId),
			set: {
				vercelSandboxId: sandboxInfo.sandboxId,
				previewUrl: sandboxInfo.url,
				status: "running",
				lastActivityAt: new Date(),
			},
		});

	const result = {
		sandboxId: sandboxInfo.sandboxId,
		url: sandboxInfo.url,
		created: true,
		restored: !sandboxInfo.created,
	};
	void import("@/server/studio/sandbox/prune-vercel-snapshots.js")
		.then((m) => m.pruneVercelSandboxSnapshots())
		.catch((error) => console.warn("[studio] snapshot prune failed:", error));
	return result;
};

export const ensureProjectVercelSandbox = (actor: StudioActor) =>
	runWithStudioActor(actor, () => ensureInContext(actor));

export const killProjectVercelSandbox = (actor: StudioActor) =>
	runWithStudioActor(actor, async () => {
		await getStudioRuntime().activeSandboxProvider?.terminate();
		clearStudioRuntime(actor);
		await db
			.update(studioVercelSandbox)
			.set({ status: "killed", lastActivityAt: new Date() })
			.where(eq(studioVercelSandbox.projectId, actor.projectId));
		void import("@/server/studio/sandbox/prune-vercel-snapshots.js")
			.then((m) => m.pruneVercelSandboxSnapshots())
			.catch((error) =>
				console.warn("[studio] snapshot prune failed:", error),
			);
	});
