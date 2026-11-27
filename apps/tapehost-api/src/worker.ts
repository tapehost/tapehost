/**
 * Postgres deployment worker — run as a long-lived service or one-shot job.
 *
 * Drains `deployment_queue` until empty (sequential per partition), then exits
 * unless TAPEHOST_DEPLOYMENT_WORKER_LOOP=1 (always-on poller).
 */
import "./load-env.js";
import { runDeploymentWorkerOnce, runDeploymentWorkerUntilIdle } from "../server/queues/serverless-build-worker.js";

const loop = process.env.TAPEHOST_DEPLOYMENT_WORKER_LOOP === "1";
const pollMs = Number(process.env.TAPEHOST_DEPLOYMENT_WORKER_POLL_MS ?? 3000);
const batch = Number(process.env.TAPEHOST_DEPLOYMENT_WORKER_BATCH ?? 20);

const main = async () => {
	if (loop) {
		console.log("deployment worker: loop mode");
		for (;;) {
			const ran = await runDeploymentWorkerOnce();
			if (!ran) {
				await new Promise((r) => setTimeout(r, pollMs));
			}
		}
	}
	console.log("deployment worker: drain batch", batch);
	await runDeploymentWorkerUntilIdle(batch);
	console.log("deployment worker: idle");
};

void main();