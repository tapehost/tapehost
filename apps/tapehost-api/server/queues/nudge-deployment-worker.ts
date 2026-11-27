import { IS_SERVERLESS, allowLocalBuildExecutionOnApi } from "@tapehost/server/runtime/serverless";

/** Fire-and-forget worker wake-up (Go worker HTTP or inline dev loop on API). */
export const nudgeDeploymentWorker = () => {
	const remote = process.env.DEPLOYMENT_WORKER_URL?.trim();
	const token = process.env.DEPLOYMENT_WORKER_TOKEN?.trim();
	if (remote) {
		const base = remote.replace(/\/$/, "");
		const url = base.endsWith("/poll") ? base : `${base}/poll`;
		void fetch(url, {
			method: "POST",
			headers: {
				...(token ? { Authorization: `Bearer ${token}` } : {}),
			},
		}).catch((err) => {
			console.error("deployment worker nudge failed:", err);
		});
		return;
	}
	const inlineAllowed =
		!IS_SERVERLESS ||
		allowLocalBuildExecutionOnApi() ||
		process.env.DEPLOYMENT_WORKER_INLINE === "1";
	if (inlineAllowed && process.env.DEPLOYMENT_WORKER_INLINE !== "0") {
		void import("./serverless-build-worker.js").then((m) =>
			m.runDeploymentWorkerUntilIdle(20),
		);
	}
};