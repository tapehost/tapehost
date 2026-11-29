import type { TapehostClient } from "./trpc";

export async function findNewestDeploymentAfter(
	client: TapehostClient,
	applicationId: string,
	previousTopId: string | null,
): Promise<string> {
	const deadline = Date.now() + 60_000;
	while (Date.now() < deadline) {
		const list = await client.deployment.all.query({ applicationId });
		const top = list[0];
		if (top && top.deploymentId !== previousTopId) {
			return top.deploymentId;
		}
		await new Promise((r) => setTimeout(r, 800));
	}
	throw new Error("Timed out waiting for deployment to appear in queue");
}

export async function waitForDeploymentById(
	client: TapehostClient,
	deploymentId: string,
	opts: { showLogs?: boolean; onLogLine?: (line: string) => void },
): Promise<{ status: string; errorMessage?: string | null }> {
	const pollMs = 1500;
	const timeoutMs = 45 * 60 * 1000;
	const started = Date.now();
	let afterSeq = 0;
	const terminal = new Set(["done", "error", "cancelled"]);

	while (Date.now() - started < timeoutMs) {
		const poll = await client.deployment.pollLogs.query({
			deploymentId,
			afterSeq,
		});
		if (opts.showLogs) {
			for (const row of poll.lines) {
				opts.onLogLine?.(row.chunk);
			}
			afterSeq = poll.lastSeq;
		}
		if (terminal.has(poll.status)) {
			return { status: poll.status, errorMessage: poll.errorMessage };
		}
		await new Promise((r) => setTimeout(r, pollMs));
	}
	throw new Error("Deployment timed out");
}