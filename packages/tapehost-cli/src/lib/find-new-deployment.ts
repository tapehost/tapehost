import { TRPCClientError } from "@trpc/client";
import type { TapehostClient } from "./trpc";

const terminal = new Set(["done", "error", "cancelled"]);

const isTransientAuthError = (error: unknown) => {
	if (!(error instanceof TRPCClientError)) {
		return false;
	}
	const code = error.data?.code;
	if (code === "UNAUTHORIZED" || code === "TOO_MANY_REQUESTS") {
		return true;
	}
	const message = error.message ?? "";
	if (message === "UNAUTHORIZED") {
		return true;
	}
	return /unauthorized/i.test(message);
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const authBackoffMs = (n: number) => Math.min(1000 * n, 8000);

export async function findNewestDeploymentAfter(
	client: TapehostClient,
	projectId: string,
	previousTopId: string | null,
): Promise<string> {
	const deadline = Date.now() + 60_000;
	let authBlips = 0;
	while (Date.now() < deadline) {
		try {
			const list = await client.deployment.allByProject.query({ projectId });
			authBlips = 0;
			const top = list[0];
			if (top && top.deploymentId !== previousTopId) {
				return top.deploymentId;
			}
		} catch (error) {
			if (isTransientAuthError(error)) {
				authBlips += 1;
				await sleep(authBackoffMs(authBlips));
				continue;
			}
			throw error;
		}
		await sleep(800);
	}
	throw new Error("Timed out waiting for deployment to appear in queue");
}

export async function waitForDeploymentById(
	client: TapehostClient,
	deploymentId: string,
	projectId: string,
	opts: {
		showLogs?: boolean;
		onLogLine?: (line: string) => void;
		onAuthBlip?: () => void;
	},
): Promise<{ status: string; errorMessage?: string | null }> {
	const pollMs = 2500;
	const timeoutMs = 45 * 60 * 1000;
	const started = Date.now();
	let afterSeq = 0;
	let authBlips = 0;

	while (Date.now() - started < timeoutMs) {
		try {
			const list = await client.deployment.allByProject.query({ projectId });
			const row = list.find((d) => d.deploymentId === deploymentId);
			if (!row) {
				throw new Error("Deployment not found");
			}

			if (opts.showLogs) {
				try {
					const poll = await client.deployment.pollLogs.query({
						deploymentId,
						afterSeq,
					});
					for (const line of poll.lines) {
						opts.onLogLine?.(line.chunk);
					}
					afterSeq = poll.lastSeq;
				} catch (error) {
					if (!isTransientAuthError(error)) {
						throw error;
					}
					authBlips += 1;
					opts.onAuthBlip?.();
					await sleep(authBackoffMs(authBlips));
				}
			}

			const status = row.status;
			if (terminal.has(status)) {
				return {
					status,
					errorMessage:
						"errorMessage" in row && typeof row.errorMessage === "string"
							? row.errorMessage
							: null,
				};
			}

			authBlips = 0;
		} catch (error) {
			if (isTransientAuthError(error)) {
				authBlips += 1;
				opts.onAuthBlip?.();
				await sleep(authBackoffMs(authBlips));
				continue;
			}
			throw error;
		}

		await sleep(pollMs);
	}
	throw new Error("Deployment timed out");
}