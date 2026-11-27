import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { IS_SERVERLESS, requireRemoteTapehostBuildWorker } from "@tapehost/server/runtime/serverless";
import type { DewebPublishResult, DewebPublishSpec } from "./types";
import { defaultRepoRoot, resolveExistingBinary } from "./resolve-bin";
import {
	assertOperatorPublishEnvForProfile,
	dewebPublisherChildEnv,
} from "./operator-publish-env";
import { spawnWithLineStream } from "./stream-exec";

export const resolveDewebPublisher = () =>
	resolveExistingBinary(
		process.env.TAPEHOST_DEWEB_PUBLISHER,
		["bin/deweb-deployer"],
		"deweb-deployer",
	);

const invokeHttpPublish = async (
	baseUrl: string,
	spec: DewebPublishSpec,
	onLog?: (line: string) => void,
): Promise<DewebPublishResult> => {
	const url = `${baseUrl.replace(/\/$/, "")}/v1/publish-site`;
	const token = process.env.TAPEHOST_BUILD_HTTP_TOKEN?.trim();
	onLog?.(`POST ${url}`);
	const body: DewebPublishSpec = {
		...spec,
		profile: spec.profile ?? defaultDewebProfile(),
		fallbackPath: spec.fallbackPath ?? "index.html",
		repoRoot: spec.repoRoot,
		privateKey: undefined,
	};
	const res = await fetch(url, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			...(token ? { Authorization: `Bearer ${token}` } : {}),
		},
		body: JSON.stringify(body),
	});
	const parsed = (await res.json().catch(() => ({}))) as DewebPublishResult & {
		error?: string;
	};
	if (!res.ok) {
		throw new Error(
			parsed.error
				? `DeWEB publish worker: ${parsed.error}`
				: `DeWEB publish worker: ${res.statusText}`,
		);
	}
	if (!parsed.container?.trim()) {
		throw new Error("DeWEB publish worker returned no container id");
	}
	return parsed;
};

const defaultDewebProfile = () =>
	process.env.TAPEHOST_DEWEB_NETWORK_PROFILE?.trim() ||
	process.env.TAPEHOST_BUILD_NETWORK_PROFILE?.trim() ||
	"operator-testnet-1952";

const uniqueLines = (text: string) => {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const line of text.split("\n")) {
		const trimmed = line.trim();
		if (!trimmed || seen.has(trimmed)) continue;
		seen.add(trimmed);
		out.push(trimmed);
	}
	return out;
};

const summarizePublishFailure = (stderr: string) => {
	const lines = uniqueLines(stderr);
	const partial = [...lines]
		.reverse()
		.find(
			(l) =>
				l.startsWith("publish:") ||
				l.includes("partial failure") ||
				l.includes("upload stalled"),
		);
	const stageLine = [...lines]
		.reverse()
		.find(
			(l) =>
				l.includes("setFallback:") ||
				l.startsWith("setFallback ") ||
				l.includes("putFile") ||
				l.includes("appendChunk"),
		);
	const tx =
		partial?.match(/\b(0x[a-fA-F0-9]{64})\b/)?.[1] ??
		stageLine?.match(/\b(0x[a-fA-F0-9]{64})\b/)?.[1];

	if (
		partial &&
		(partial.includes("indexer lag") ||
			partial.includes("not mined within") ||
			partial.includes("upload stalled"))
	) {
		const stage =
			stageLine?.match(/setFallback (?:(\S+):)?/)?.[1] ??
			stageLine?.match(/putFile (\S+)/)?.[1] ??
			stageLine?.match(/appendChunk ([^\s]+)/)?.[1] ??
			(partial.includes("setFallback") ? "index.html (setFallback)" : "on-chain step");
		return [
			"DeWEB publish failed during on-chain upload (not during build).",
			`Cause: X Layer testnet RPC did not return a transaction receipt in time (${stage}). The transaction was likely broadcast${tx ? ` (${tx})` : ""}.`,
			"Bundle files may already be on-chain; check the explorer or retry after a minute.",
			partial,
		].join("\n");
	}
	if (partial) {
		return `DeWEB publish failed: ${partial}`;
	}
	return null;
};

const compactPublishLog = (stderr: string, maxLines = 32) => {
	const lines = uniqueLines(stderr);
	const start = Math.max(0, lines.length - maxLines);
	return lines.slice(start).join("\n");
};

export const invokeDewebPublish = async (
	spec: DewebPublishSpec,
	onLog?: (line: string) => void,
): Promise<DewebPublishResult> => {
	const workerUrl = process.env.TAPEHOST_BUILD_WORKER_URL?.trim();
	if (workerUrl) {
		return invokeHttpPublish(workerUrl, spec, onLog);
	}
	if (IS_SERVERLESS) {
		requireRemoteTapehostBuildWorker();
	}
	const publisher = await resolveDewebPublisher();
	const specDir = await fs.mkdtemp(path.join(os.tmpdir(), "deweb-publish-spec-"));
	const specPath = path.join(specDir, "spec.json");
	const resultPath = `${specPath}.result.json`;

	const body: DewebPublishSpec = {
		...spec,
		profile: spec.profile ?? defaultDewebProfile(),
		fallbackPath: spec.fallbackPath ?? "index.html",
		repoRoot: spec.repoRoot ?? defaultRepoRoot(),
	};
	await fs.writeFile(specPath, JSON.stringify(body, null, 2), "utf8");

	const profile = body.profile ?? defaultDewebProfile();
	assertOperatorPublishEnvForProfile(profile);

	onLog?.(`exec ${publisher} publish-site ${specPath}`);
	const publishEnv = {
		...dewebPublisherChildEnv(),
		DEWEB_PUBLISH_SPEC: specPath,
		DEWEB_PUBLISH_RESULT: resultPath,
	};
	try {
		await spawnWithLineStream(publisher, ["publish-site", specPath], {
			cwd: defaultRepoRoot(),
			env: publishEnv,
			onLine: (line) => onLog?.(line),
			timeoutMs: Number(process.env.TAPEHOST_PUBLISH_TIMEOUT_MS) || 25 * 60 * 1000,
			trackAsDeploymentId: spec.deploymentId,
		});
	} catch (error) {
		const err = error as NodeJS.ErrnoException & {
			stdout?: string;
			stderr?: string;
		};
		const stderr = err.stderr ?? "";
		const stdout = err.stdout ?? "";
		const summary = summarizePublishFailure(stderr);
		const logTail = compactPublishLog([stderr, stdout].filter(Boolean).join("\n"));
		const tail = [stderr.trim(), stdout.trim(), err.message]
			.filter(Boolean)
			.join("\n");
		if (tail.includes("TAPEHOST_API_URL and signing token required")) {
			throw new Error(
				"DeWEB publish failed: operator signing is not configured. Set DEPLOYMENT_WORKER_TOKEN (or TAPEHOST_OPERATOR_SIGNING_TOKEN) and ensure TAPEHOST_API_URL points at tapehost-api (defaults to http://127.0.0.1:4000 in dev).\n" +
					logTail,
			);
		}
		if (
			tail.includes("publish: invalid network profile") &&
			tail.includes("operator-testnet-1952")
		) {
			throw new Error(
				"DeWEB publish failed: bin/deweb-deployer is outdated (rebuild with pnpm build:go). Operator publishing needs profile operator-testnet-1952.\n" +
					logTail,
			);
		}
		if (summary) {
			throw new Error(
				logTail ? `${summary}\n\n--- recent log ---\n${logTail}` : summary,
			);
		}
		throw new Error(
			logTail
				? `DeWEB publish failed:\n${logTail}`
				: "DeWEB publish failed (no output from deweb-deployer)",
		);
	}

	let raw: string;
	try {
		raw = await fs.readFile(resultPath, "utf8");
	} catch {
		throw new Error(
			`DeWEB publish exited without result file (see output above). Is Foundry installed and is testnet harness deployed?`,
		);
	}
	const parsed = JSON.parse(raw) as DewebPublishResult;
	if (!parsed.container?.trim()) {
		throw new Error("DeWEB publish produced no container id");
	}
	return parsed;
};