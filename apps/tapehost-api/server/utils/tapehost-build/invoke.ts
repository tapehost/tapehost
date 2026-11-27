import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { IS_SERVERLESS, requireRemoteTapehostBuildWorker } from "@tapehost/server/runtime/serverless";
import type { TapehostBuildJobResult, TapehostBuildJobSpec } from "./types";
import {
	defaultRepoRoot,
	resolveExistingBinary,
} from "./resolve-bin";
import { spawnWithLineStream } from "./stream-exec";

export const resolveBuildRunner = () =>
	resolveExistingBinary(
		process.env.TAPEHOST_BUILD_RUNNER,
		["bin/build-runner"],
		"build-runner",
	);

export const invokeTapehostBuild = async (
	spec: TapehostBuildJobSpec,
	onLog?: (line: string) => void,
): Promise<TapehostBuildJobResult> => {
	const workerUrl = process.env.TAPEHOST_BUILD_WORKER_URL?.trim();
	if (workerUrl) {
		return invokeHttpBuild(workerUrl, spec, onLog);
	}
	if (IS_SERVERLESS) {
		requireRemoteTapehostBuildWorker();
	}
	return invokeSubprocessBuild(spec, onLog);
};

const invokeHttpBuild = async (
	baseUrl: string,
	spec: TapehostBuildJobSpec,
	onLog?: (line: string) => void,
): Promise<TapehostBuildJobResult> => {
	const url = `${baseUrl.replace(/\/$/, "")}/v1/build`;
	const token = process.env.TAPEHOST_BUILD_HTTP_TOKEN?.trim();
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
		| TapehostBuildJobResult
		| { error?: string };
	if (!res.ok) {
		const msg =
			typeof body === "object" && body && "error" in body
				? String(body.error)
				: res.statusText;
		throw new Error(`tapehost-build worker: ${msg}`);
	}
	return body as TapehostBuildJobResult;
};

const invokeSubprocessBuild = async (
	spec: TapehostBuildJobSpec,
	onLog?: (line: string) => void,
): Promise<TapehostBuildJobResult> => {
	const runner = await resolveBuildRunner();
	const specDir = await fs.mkdtemp(path.join(os.tmpdir(), "tapehost-build-spec-"));
	const specPath = path.join(specDir, "spec.json");
	const resultPath = `${specPath}.result.json`;
	await fs.writeFile(specPath, JSON.stringify(spec, null, 2), "utf8");

	const env = [
		`PATH=${process.env.PATH ?? ""}`,
		"CI=true",
		`TAPEHOST_BUILD_SPEC=${specPath}`,
		`TAPEHOST_BUILD_RESULT=${resultPath}`,
		`TAPEHOST_BUILD_EXECUTOR=${process.env.TAPEHOST_BUILD_EXECUTOR ?? "local"}`,
		`TAPEHOST_ALLOW_NODE_BUILD=${process.env.TAPEHOST_ALLOW_NODE_BUILD ?? "1"}`,
	];
	if (process.env.TAPEHOST_BUILD_DOCKER_IMAGE?.trim()) {
		env.push(`TAPEHOST_BUILD_DOCKER_IMAGE=${process.env.TAPEHOST_BUILD_DOCKER_IMAGE}`);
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
	return JSON.parse(raw) as TapehostBuildJobResult;
};