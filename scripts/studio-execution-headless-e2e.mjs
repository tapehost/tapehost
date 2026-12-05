#!/usr/bin/env node
/**
 * API-only Studio execution E2E (no browser).
 *
 * Auth (first match):
 *   - TAPEHOST_API_KEY or ~/.config/tapehost/credentials.json (x-api-key)
 *   - STUDIO_SESSION_COOKIE (Better Auth session cookie)
 *
 * Optional: TAPEHOST_ORG_SLUG, STUDIO_PROJECT_ID, STUDIO_CHAT_ID,
 * DEPLOYMENT_WORKER_TOKEN (re-kick internal runner), TAPEHOST_API_URL (default :4000)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
/**
 * Run: pnpm run studio:e2e-headless
 */
import { createRequire } from "node:module";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.dirname(scriptDir);
const requireFromApi = createRequire(
	path.join(repoRoot, "apps/tapehost-api/package.json"),
);
const superjson = requireFromApi("superjson");

const loadEnvFile = (filePath) => {
	if (!fs.existsSync(filePath)) {
		return;
	}
	for (const line of fs.readFileSync(filePath, "utf8").split("\n")) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith("#")) {
			continue;
		}
		const eq = trimmed.indexOf("=");
		if (eq === -1) {
			continue;
		}
		const key = trimmed.slice(0, eq).trim();
		if (process.env[key]) {
			continue;
		}
		let value = trimmed.slice(eq + 1).trim();
		if (
			(value.startsWith('"') && value.endsWith('"')) ||
			(value.startsWith("'") && value.endsWith("'"))
		) {
			value = value.slice(1, -1);
		}
		process.env[key] = value;
	}
};
loadEnvFile(path.join(repoRoot, "apps/tapehost-api/.env"));

const apiBase = (process.env.TAPEHOST_API_URL ?? "http://127.0.0.1:4000").replace(
	/\/$/,
	"",
);
const timeoutMs = Number(process.env.STUDIO_E2E_TIMEOUT_MS ?? 900_000);
const prompt =
	process.env.STUDIO_E2E_PROMPT?.trim() ||
	"Create a minimal hello world Vite landing page with a centered blue heading that says Hello Studio E2E.";

const log = (step, detail) => {
	const line =
		typeof detail === "string"
			? detail
			: JSON.stringify(detail, (_, v) => (typeof v === "bigint" ? v.toString() : v));
	console.log(`[${step}] ${line}`);
};

const loadApiKey = () => {
	if (process.env.TAPEHOST_API_KEY?.trim()) {
		return process.env.TAPEHOST_API_KEY.trim();
	}
	const credPath = path.join(os.homedir(), ".config", "tapehost", "credentials.json");
	if (!fs.existsSync(credPath)) {
		return null;
	}
	const raw = JSON.parse(fs.readFileSync(credPath, "utf8"));
	if (raw.session?.apiKey?.trim()) {
		return raw.session.apiKey.trim();
	}
	if (raw.profiles && typeof raw.profiles === "object") {
		for (const profile of Object.values(raw.profiles)) {
			if (profile?.apiKey?.trim()) {
				return profile.apiKey.trim();
			}
		}
	}
	return null;
};

const resolveAuth = () => {
	const apiKey = loadApiKey();
	if (apiKey) {
		const headers = { "x-api-key": apiKey };
		const orgSlug = process.env.TAPEHOST_ORG_SLUG?.trim();
		if (orgSlug) {
			headers["x-tapehost-org-slug"] = orgSlug;
		}
		return { mode: "api-key", headers };
	}
	const cookie = process.env.STUDIO_SESSION_COOKIE?.trim();
	if (cookie) {
		return { mode: "session-cookie", headers: { cookie } };
	}
	return null;
};

const parseTrpcBody = (text, label) => {
	if (!text.trim()) {
		throw new Error(`${label}: empty response body`);
	}
	let body;
	try {
		body = JSON.parse(text);
	} catch {
		body = superjson.parse(text);
	}
	const payload = Array.isArray(body) ? body[0] : body;
	if (payload?.error) {
		const msg =
			payload.error.json?.message ??
			payload.error.message ??
			JSON.stringify(payload.error).slice(0, 300);
		throw new Error(`${label}: ${msg}`);
	}
	const data = payload?.result?.data?.json;
	if (data === undefined) {
		throw new Error(`${label}: unexpected shape ${text.slice(0, 300)}`);
	}
	return data;
};

const trpcMutate = async (procedure, input, authHeaders) => {
	const res = await fetch(`${apiBase}/api/trpc/${procedure}`, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			...authHeaders,
		},
		body: JSON.stringify({ json: input }),
	});
	const text = await res.text();
	if (!res.ok) {
		throw new Error(`${procedure}: HTTP ${res.status} ${text.slice(0, 300)}`);
	}
	return parseTrpcBody(text, procedure);
};

const consumeExecutionStream = async ({
	executionId,
	projectId,
	authHeaders,
}) => {
	const url = `${apiBase}/api/studio/execution-stream?executionId=${encodeURIComponent(executionId)}&afterSeq=0`;
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);

	const res = await fetch(url, {
		headers: {
			...authHeaders,
			"x-tapehost-studio-project": projectId,
		},
		signal: controller.signal,
	});

	if (!res.ok) {
		const errText = await res.text();
		throw new Error(
			`execution-stream HTTP ${res.status}: ${errText.slice(0, 400)}`,
		);
	}
	if (!res.body) {
		throw new Error("execution-stream: no body");
	}

	const decoder = new TextDecoder();
	let buffer = "";
	let doneEvent = null;
	const seenTypes = [];

	const reader = res.body.getReader();
	while (true) {
		const { done, value } = await reader.read();
		if (done) {
			break;
		}
		buffer += decoder.decode(value, { stream: true });
		const lines = buffer.split("\n");
		buffer = lines.pop() ?? "";
		for (const line of lines) {
			if (!line.startsWith("data: ")) {
				continue;
			}
			let data;
			try {
				data = JSON.parse(line.slice(6));
			} catch {
				continue;
			}
			if (data.type && !seenTypes.includes(data.type)) {
				seenTypes.push(data.type);
			}
			if (data.type === "execution-event") {
				const t = data.eventType ?? data.payload?.type;
				if (t && !seenTypes.includes(`event:${t}`)) {
					seenTypes.push(`event:${t}`);
				}
			}
			if (data.type === "error") {
				log("stream-error", data.error ?? data);
			}
			if (data.type === "execution-done") {
				doneEvent = data;
			}
		}
		if (doneEvent) {
			try {
				await reader.cancel();
			} catch {
				/* closed */
			}
			break;
		}
	}

	clearTimeout(timer);
	return { doneEvent, seenTypes };
};

const runWithWorkerToken = async () => {
	const token = process.env.DEPLOYMENT_WORKER_TOKEN?.trim();
	if (!token) {
		log("worker-path", "skipped (DEPLOYMENT_WORKER_TOKEN unset)");
		return null;
	}
	log("auth", "deployment-worker-token");
	const res = await fetch(`${apiBase}/internal/studio-execution/headless-e2e`, {
		method: "POST",
		headers: {
			authorization: `Bearer ${token}`,
			"content-type": "application/json",
		},
		body: JSON.stringify({
			prompt,
			projectId: process.env.STUDIO_PROJECT_ID?.trim() || undefined,
			chatId: process.env.STUDIO_CHAT_ID?.trim() || undefined,
			timeoutMs,
		}),
	});
	const text = await res.text();
	if (!text.trim()) {
		throw new Error(`headless-e2e: empty body (HTTP ${res.status})`);
	}
	const body = JSON.parse(text);
	if (!res.ok) {
		throw new Error(`headless-e2e: HTTP ${res.status} ${text.slice(0, 400)}`);
	}
	log("headless-e2e.result", body);
	return body;
};

const main = async () => {
	log("config", { apiBase, timeoutMs, promptLength: prompt.length });

	const workerResult = await runWithWorkerToken().catch((error) => {
		log("worker-path.skipped", error.message);
		return null;
	});
	if (workerResult) {
		const result = workerResult.result ?? {};
		if (
			workerResult.status === "completed" &&
			result.buildPassed === true &&
			result.previewOk === true &&
			result.verified === true
		) {
			log("PASS", workerResult);
			return;
		}
		console.error("FAIL assertions (worker path)", workerResult);
		process.exit(1);
	}

	const auth = resolveAuth();
	if (!auth) {
		console.error(
			"FAIL auth: set DEPLOYMENT_WORKER_TOKEN (with studio_session in DB), TAPEHOST_API_KEY, CLI credentials, or STUDIO_SESSION_COOKIE",
		);
		process.exit(1);
	}
	log("auth", auth.mode);

	const health = await fetch(`${apiBase}/health`);
	const healthText = await health.text();
	if (!health.ok || !healthText.trim()) {
		console.error("FAIL health", health.status, healthText);
		process.exit(1);
	}
	log("health", healthText);

	let projectId = process.env.STUDIO_PROJECT_ID?.trim() || "";
	let chatId = process.env.STUDIO_CHAT_ID?.trim() || "";

	if (!projectId || !chatId) {
		const created = await trpcMutate(
			"studio.create",
			{ name: "Headless E2E" },
			auth.headers,
		);
		projectId = created.projectId;
		chatId = created.chatId;
		log("studio.create", { projectId, chatId, previewUrl: created.previewUrl ?? null });
	} else {
		log("studio.existing", { projectId, chatId });
	}

	const userMessageId = `u-e2e-${Date.now()}`;
	const assistantMessageId = `a-e2e-${Date.now()}`;
	const start = await trpcMutate(
		"studio.startExecution",
		{
			projectId,
			chatId,
			prompt,
			isEdit: false,
			assistantMessageId,
			userMessage: {
				id: userMessageId,
				role: "user",
				content: prompt,
			},
		},
		auth.headers,
	);
	log("studio.startExecution", start);

	const token = process.env.DEPLOYMENT_WORKER_TOKEN?.trim();
	if (token) {
		const kick = await fetch(
			`${apiBase}/internal/studio-execution/run/${start.executionId}`,
			{
				method: "POST",
				headers: { authorization: `Bearer ${token}` },
			},
		);
		log("internal.runner.kick", {
			status: kick.status,
			body: (await kick.text()).slice(0, 200),
		});
	}

	const { doneEvent, seenTypes } = await consumeExecutionStream({
		executionId: start.executionId,
		projectId,
		authHeaders: auth.headers,
	});
	log("execution-stream.seen", seenTypes);

	if (!doneEvent) {
		console.error("FAIL execution did not emit execution-done before stream closed");
		process.exit(1);
	}
	log("execution-done", doneEvent);

	const result = doneEvent.result ?? {};
	const status = doneEvent.status;
	const buildPassed = result.buildPassed === true;
	const previewOk = result.previewOk === true;
	const verified = result.verified === true;

	if (status !== "completed" || !buildPassed || !previewOk || !verified) {
		console.error("FAIL assertions", {
			status,
			buildPassed,
			previewOk,
			verified,
			error: doneEvent.error,
		});
		process.exit(1);
	}

	log("PASS", {
		executionId: start.executionId,
		status,
		buildPassed,
		previewOk,
		verified,
	});
};

main().catch((error) => {
	console.error("FAIL", error instanceof Error ? error.message : error);
	process.exit(1);
});