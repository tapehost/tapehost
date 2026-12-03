import { db } from "@tapehost/server/db";
import { eq } from "drizzle-orm";
import { studioSession } from "@/server/db/schema/studio-session";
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

/** Persists the project's files; called after every successful apply. */
export const saveStudioProjectFiles = async (
	projectId: string,
	files: Record<string, string>,
) => {
	await db
		.update(studioSession)
		.set({ files, updatedAt: new Date() })
		.where(eq(studioSession.projectId, projectId));
};

const loadStudioProjectFiles = async (
	projectId: string,
): Promise<Record<string, string>> => {
	const [row] = await db
		.select({ files: studioSession.files })
		.from(studioSession)
		.where(eq(studioSession.projectId, projectId))
		.limit(1);
	return row?.files ?? {};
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

/** Writes saved files into a freshly started sandbox, then reinstalls packages and restarts Vite. */
const restoreStudioFiles = async (
	provider: VercelProvider,
	files: Record<string, string>,
) => {
	for (const [path, content] of Object.entries(files)) {
		if (path === "package.json") continue;
		const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
		if (dir) await provider.runCommand(`mkdir -p /vercel/sandbox/${dir}`);
		await provider.writeFile(path, content);
	}
	if (files["package.json"] !== undefined) {
		await provider.writeFile("package.json", files["package.json"]);
		await provider.runCommand("npm install");
	}
	await provider.restartViteServer();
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
	const sandboxInfo = await provider.createSandbox();
	await provider.setupViteApp();

	const saved = await loadStudioProjectFiles(actor.projectId);
	const savedPaths = Object.keys(saved);
	if (savedPaths.length > 0) {
		await restoreStudioFiles(provider, saved);
	}

	rt.activeSandboxProvider = provider;
	rt.sandboxData = { sandboxId: sandboxInfo.sandboxId, url: sandboxInfo.url };
	rt.existingFiles = new Set(savedPaths);
	const now = Date.now();
	rt.sandboxState = {
		fileCache: {
			files: Object.fromEntries(
				savedPaths.map((path) => [
					path,
					{ content: saved[path]!, lastModified: now },
				]),
			),
			lastSync: now,
			sandboxId: sandboxInfo.sandboxId,
		},
	};

	const nowDate = new Date();
	if (existing) {
		await db
			.update(studioVercelSandbox)
			.set({
				vercelSandboxId: sandboxInfo.sandboxId,
				previewUrl: sandboxInfo.url,
				status: "running",
				lastActivityAt: nowDate,
			})
			.where(eq(studioVercelSandbox.id, existing.id));
	} else {
		await db.insert(studioVercelSandbox).values({
			projectId: actor.projectId,
			userId: actor.userId,
			organizationId: actor.organizationId,
			vercelSandboxId: sandboxInfo.sandboxId,
			previewUrl: sandboxInfo.url,
			provider: "vercel",
			status: "running",
			lastActivityAt: nowDate,
		});
	}

	return {
		sandboxId: sandboxInfo.sandboxId,
		url: sandboxInfo.url,
		created: true,
		restored: savedPaths.length > 0,
	};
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
	});
