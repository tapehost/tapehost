import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { IS_SERVERLESS, requireRemoteSavvieBuildWorker } from "@savvie/server/runtime/serverless";
import type { SavvieBuildJobResult, SavvieBuildJobSpec } from "./types";
import {
	defaultRepoRoot,
	resolveExistingBinary,
} from "./resolve-bin";
import { spawnWithLineStream } from "./stream-exec";

export const resolveBuildRunner = () =>
	resolveExistingBinary(
		process.env.SAVVIE_BUILD_RUNNER,
		["bin/build-runner"],
		"build-runner",
	);

export const invokeSavvieBuild = async (
	spec: SavvieBuildJobSpec,
	onLog?: (line: string) => void,
): Promise<SavvieBuildJobResult> => {
	const workerUrl = process.env.SAVVIE_BUILD_WORKER_URL?.trim();
	if (workerUrl) {
		return invokeHttpBuild(workerUrl, spec, onLog);
	}
	if (IS_SERVERLESS) {
		requireRemoteSavvieBuildWorker();
	}
	return invokeSubprocessBuild(spec, onLog);
};

const invokeHttpBuild = async (
	baseUrl: string,
	spec: SavvieBuildJobSpec,
	onLog?: (line: string) => void,
): Promise<SavvieBuildJobResult> => {
	const url = `${baseUrl.replace(/\/$/, "")}/v1/build`;
	const token = process.env.SAVVIE_BUILD_HTTP_TOKEN?.trim();
	onLog?.(`POST ${url}`);
	const res = await fetch(url, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			...(token ? { Authorization: `Bearer ${token}` } : {}),
		},
		body: JSON.stringify(spec),
	});
	const body = (await res.json().catch(() => ({}))) as
		| SavvieBuildJobResult
		| { error?: string };
	if (!res.ok) {
		const msg =
			typeof body === "object" && body && "error" in body
				? String(body.error)
				: res.statusText;
		throw new Error(`savvie-build worker: ${msg}`);
	}
	return body as SavvieBuildJobResult;
};

const invokeSubprocessBuild = async (
	spec: SavvieBuildJobSpec,
	onLog?: (line: string) => void,
): Promise<SavvieBuildJobResult> => {
	const runner = await resolveBuildRunner();
	const specDir = await fs.mkdtemp(path.join(os.tmpdir(), "savvie-build-spec-"));
	const specPath = path.join(specDir, "spec.json");
	const resultPath = `${specPath}.result.json`;
	await fs.writeFile(specPath, JSON.stringify(spec, null, 2), "utf8");

	const env = [
		`PATH=${process.env.PATH ?? ""}`,
		"CI=true",
		`SAVVIE_BUILD_SPEC=${specPath}`,
		`SAVVIE_BUILD_RESULT=${resultPath}`,
		`SAVVIE_BUILD_EXECUTOR=${process.env.SAVVIE_BUILD_EXECUTOR ?? "local"}`,
		`SAVVIE_ALLOW_NODE_BUILD=${process.env.SAVVIE_ALLOW_NODE_BUILD ?? "1"}`,
	];
	if (process.env.SAVVIE_BUILD_DOCKER_IMAGE?.trim()) {
		env.push(`SAVVIE_BUILD_DOCKER_IMAGE=${process.env.SAVVIE_BUILD_DOCKER_IMAGE}`);
	}

	onLog?.(`exec ${runner} ${specPath}`);
	const childEnv = Object.fromEntries(
		env.map((e) => {
			const i = e.indexOf("=");
			return [e.slice(0, i), e.slice(i + 1)];
		}),
	);
	await spawnWithLineStream(runner, [specPath], {
		cwd: defaultRepoRoot(),
		env: { ...process.env, ...childEnv },
		onLine: (line) => onLog?.(line),
		trackAsDeploymentId: spec.deploymentId,
	});

	const raw = await fs.readFile(resultPath, "utf8");
	return JSON.parse(raw) as SavvieBuildJobResult;
};