import { eq } from "drizzle-orm";
import { db } from "@tapehost/server/db";
import { studioVercelSandbox } from "@/server/db/schema/studio-vercel-sandbox";
import { ensureProjectVercelSandbox } from "@/server/services/studio-vercel-sandbox";
import type { StudioActor } from "../studio-actor.js";
import { getStudioRuntime } from "../studio-runtime.js";
import type { VercelProvider } from "../sandbox/vercel-provider.js";

export type StudioAgentToolName =
	| "get_sandbox_status"
	| "restart_sandbox"
	| "run_build"
	| "check_preview_live"
	| "fetch_site_snapshot"
	| "diagnose_sandbox";

export type StudioToolResult = {
	ok: boolean;
	summary: string;
	data?: Record<string, unknown>;
};

const probeVite = async (provider: VercelProvider) => {
	try {
		const probe = await provider.runCommand(
			"node -e \"fetch('http://127.0.0.1:5173').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\"",
		);
		return probe.exitCode === 0;
	} catch {
		return false;
	}
};

export const executeStudioAgentTool = async (
	actor: StudioActor,
	name: StudioAgentToolName,
): Promise<StudioToolResult> => {
	const rt = getStudioRuntime();
	let provider = rt.activeSandboxProvider;

	if (name === "restart_sandbox" || (name !== "get_sandbox_status" && !provider)) {
		await ensureProjectVercelSandbox(actor);
		provider = getStudioRuntime().activeSandboxProvider;
	}

	const [sandboxRow] = await db
		.select()
		.from(studioVercelSandbox)
		.where(eq(studioVercelSandbox.projectId, actor.projectId))
		.limit(1);

	const previewUrl = sandboxRow?.previewUrl ?? rt.sandboxData?.url ?? null;

	if (name === "get_sandbox_status") {
		const alive = provider ? await probeVite(provider) : false;
		return {
			ok: sandboxRow?.status === "running",
			summary: `DB status=${sandboxRow?.status ?? "none"}, viteProbe=${alive}`,
			data: {
				dbStatus: sandboxRow?.status ?? "none",
				sandboxId: sandboxRow?.vercelSandboxId ?? null,
				previewUrl,
				providerAlive: Boolean(provider),
				viteListening: alive,
			},
		};
	}

	if (!provider) {
		return { ok: false, summary: "No sandbox provider attached" };
	}

	if (name === "restart_sandbox") {
		await provider.restartViteServer();
		const live = await probeVite(provider);
		return {
			ok: live,
			summary: live
				? "Sandbox Vite dev server restarted and is listening"
				: "Restart attempted but Vite is not listening on 5173",
			data: { previewUrl, viteListening: live },
		};
	}

	if (name === "run_build") {
		const build = await provider.runCommand("npm run build");
		const tail = [build.stderr, build.stdout].filter(Boolean).join("\n").trim().slice(-4000);
		return {
			ok: build.exitCode === 0,
			summary:
				build.exitCode === 0
					? "npm run build succeeded"
					: `npm run build failed (exit ${build.exitCode})`,
			data: { exitCode: build.exitCode, logTail: tail },
		};
	}

	if (name === "check_preview_live") {
		const live = await probeVite(provider);
		return {
			ok: live,
			summary: live
				? "Preview dev server responds on port 5173"
				: "Preview dev server is not responding on port 5173",
			data: { previewUrl, viteListening: live },
		};
	}

	if (name === "fetch_site_snapshot") {
		if (!previewUrl) {
			return { ok: false, summary: "No preview URL recorded" };
		}
		const fetchRes = await provider.runCommand(
			`curl -fsSL -m 15 "${previewUrl}" | head -c 12000`,
		);
		const body = [fetchRes.stdout, fetchRes.stderr].filter(Boolean).join("\n").trim();
		return {
			ok: fetchRes.exitCode === 0 && body.length > 0,
			summary:
				fetchRes.exitCode === 0
					? `Fetched ${body.length} chars from preview`
					: "Failed to fetch preview HTML",
			data: { previewUrl, htmlSnippet: body.slice(0, 12000) },
		};
	}

	if (name === "diagnose_sandbox") {
		const vite = await probeVite(provider);
		const issues: string[] = [];
		if (sandboxRow?.status !== "running") issues.push("sandbox not marked running in DB");
		if (!vite) issues.push("vite not listening on 5173");
		if (!previewUrl) issues.push("no preview URL on record");
		return {
			ok: issues.length === 0,
			summary: issues.length ? issues.join("; ") : "Sandbox looks healthy",
			data: {
				previewUrl,
				dbStatus: sandboxRow?.status,
				viteListening: vite,
				issues,
			},
		};
	}

	return { ok: false, summary: `Unknown tool ${name}` };
};

export const STUDIO_AGENT_TOOL_NAMES: StudioAgentToolName[] = [
	"get_sandbox_status",
	"restart_sandbox",
	"run_build",
	"check_preview_live",
	"fetch_site_snapshot",
	"diagnose_sandbox",
];