import { type ChildProcess, spawn } from "node:child_process";
import { trackDeploymentChild } from "../../queues/deployment-child-registry";

const flushLines = (
	buffer: { value: string },
	chunk: string,
	onLine: (line: string) => void,
) => {
	buffer.value += chunk;
	let newlineIndex = buffer.value.indexOf("\n");
	while (newlineIndex !== -1) {
		const line = buffer.value.slice(0, newlineIndex);
		buffer.value = buffer.value.slice(newlineIndex + 1);
		const trimmed = line.trim();
		if (trimmed) onLine(trimmed);
		newlineIndex = buffer.value.indexOf("\n");
	}
};

export type SpawnStreamOptions = {
	cwd?: string;
	env?: NodeJS.ProcessEnv;
	onLine?: (line: string) => void;
	timeoutMs?: number;
	trackAsDeploymentId?: string;
};

export const spawnWithLineStream = (
	command: string,
	args: string[],
	options: SpawnStreamOptions = {},
): Promise<{ stdout: string; stderr: string; code: number | null }> => {
	return new Promise((resolve, reject) => {
		let stdout = "";
		let stderr = "";
		const onLine = options.onLine;

		const child: ChildProcess = spawn(command, args, {
			cwd: options.cwd,
			env: options.env ?? process.env,
		});
		if (options.trackAsDeploymentId) {
			trackDeploymentChild(options.trackAsDeploymentId, child);
		}

		const timeoutMs =
			options.timeoutMs ??
			(Number(process.env.TAPEHOST_PUBLISH_TIMEOUT_MS) || 25 * 60 * 1000);
		const killTimer = setTimeout(() => {
			child.kill("SIGTERM");
			setTimeout(() => child.kill("SIGKILL"), 5000);
		}, timeoutMs);

		const stdoutBuffer = { value: "" };
		const stderrBuffer = { value: "" };

		child.stdout?.on("data", (data: Buffer | string) => {
			const s = data.toString();
			stdout += s;
			if (onLine) flushLines(stdoutBuffer, s, onLine);
		});
		child.stderr?.on("data", (data: Buffer | string) => {
			const s = data.toString();
			stderr += s;
			if (onLine) flushLines(stderrBuffer, s, onLine);
		});

		child.on("error", reject);
		child.on("close", (code) => {
			clearTimeout(killTimer);
			for (const [buf, acc] of [
				[stdoutBuffer, stdout],
				[stderrBuffer, stderr],
			] as const) {
				const tail = buf.value.trim();
				if (tail && onLine) onLine(tail);
			}
			if (code === 0) {
				resolve({ stdout, stderr, code });
				return;
			}
			const err = new Error(
				`Command failed: ${command} ${args.join(" ")}`.trim(),
			) as NodeJS.ErrnoException & { stdout?: string; stderr?: string; code?: number };
			err.stdout = stdout;
			err.stderr = stderr;
			err.code = code ?? undefined;
			reject(err);
		});
	});
};