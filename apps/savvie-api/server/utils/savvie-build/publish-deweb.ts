import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { IS_SERVERLESS, requireRemoteSavvieBuildWorker } from "@savvie/server/runtime/serverless";
import type { DewebPublishResult, DewebPublishSpec } from "./types";
import { defaultRepoRoot, resolveExistingBinary } from "./resolve-bin";
import { spawnWithLineStream } from "./stream-exec";

export const resolveDewebPublisher = () =>
	resolveExistingBinary(
		process.env.SAVVIE_DEWEB_PUBLISHER,
		["bin/deweb-deployer"],
		"deweb-deployer",
	);

const invokeHttpPublish = async (
	baseUrl: string,
	spec: DewebPublishSpec,
	onLog?: (line: string) => void,
): Promise<DewebPublishResult> => {
	const url = `${baseUrl.replace(/\/$/, "")}/v1/publish-site`;
	const token = process.env.SAVVIE_BUILD_HTTP_TOKEN?.trim();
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
	process.env.SAVVIE_DEWEB_NETWORK_PROFILE?.trim() ||
	process.env.SAVVIE_BUILD_NETWORK_PROFILE?.trim() ||
	"public-testnet-1952";

export const invokeDewebPublish = async (
	spec: DewebPublishSpec,
	onLog?: (line: string) => void,
): Promise<DewebPublishResult> => {
	const workerUrl = process.env.SAVVIE_BUILD_WORKER_URL?.trim();
	if (workerUrl) {
		return invokeHttpPublish(workerUrl, spec, onLog);
	}
	if (IS_SERVERLESS) {
		requireRemoteSavvieBuildWorker();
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

	onLog?.(`exec ${publisher} publish-site ${specPath}`);
	const publishEnv = {
		...process.env,
		DEWEB_PUBLISH_SPEC: specPath,
		DEWEB_PUBLISH_RESULT: resultPath,
	};
	try {
		await spawnWithLineStream(publisher, ["publish-site", specPath], {
			cwd: defaultRepoRoot(),
			env: publishEnv,
			onLine: (line) => onLog?.(line),
			timeoutMs: Number(process.env.SAVVIE_PUBLISH_TIMEOUT_MS) || 25 * 60 * 1000,
			trackAsDeploymentId: spec.deploymentId,
		});
	} catch (error) {
		const err = error as NodeJS.ErrnoException & {
			stdout?: string;
			stderr?: string;
		};
		const stderr = err.stderr ?? "";
		const stdout = err.stdout ?? "";
		const tail = [stderr.trim(), stdout.trim(), err.message]
			.filter(Boolean)
			.join("\n");
		throw new Error(
			tail
				? `DeWEB publish failed:\n${tail}`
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