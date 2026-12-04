import type express from "express";
import {
	allowLocalBuildExecutionOnApi,
	IS_SERVERLESS,
} from "@tapehost/server/runtime/serverless";
import { runDeploymentWorkerUntilIdle } from "../queues/serverless-build-worker";
import {
	buildPlanForRemoteWorker,
	claimDeploymentWorkerJob,
	completeDeploymentWorkerJob,
	failDeploymentWorkerJob,
} from "../queues/deployment-worker-http";
import { dispatchClaimedJobsToBuildService } from "../queues/deployment-dispatch";
import { appendDeploymentLogChunks } from "../queues/deployment-logs";
import { stagedCliZipPath } from "../services/cli-source-staging";
import { ensureStagedDeploymentZip } from "../services/deployment-source-staging";

const authorizeDeploymentWorker = (
	req: express.Request,
	res: express.Response,
	next: express.NextFunction,
) => {
	const worker = process.env.DEPLOYMENT_WORKER_TOKEN?.trim();
	const cron = process.env.CRON_SECRET?.trim();
	const token = worker || cron;
	if (!token) {
		res.status(503).json({ error: "DEPLOYMENT_WORKER_TOKEN is not configured" });
		return;
	}
	const header = req.headers.authorization ?? "";
	const ok =
		(worker && header === `Bearer ${worker}`) ||
		(cron && header === `Bearer ${cron}`);
	if (!ok) {
		res.status(401).json({ error: "unauthorized" });
		return;
	}
	next();
};

const tickHandler = async (_req: express.Request, res: express.Response) => {
	if (IS_SERVERLESS && !allowLocalBuildExecutionOnApi()) {
		try {
			const batch = Number(process.env.TAPEHOST_DEPLOYMENT_WORKER_BATCH ?? 5);
			const result = await dispatchClaimedJobsToBuildService(batch);
			res.json({ ok: true, mode: "dispatch", ...result });
		} catch (err) {
			res.status(503).json({
				error: err instanceof Error ? err.message : String(err),
			});
		}
		return;
	}
	const batch = Number(process.env.TAPEHOST_DEPLOYMENT_WORKER_BATCH ?? 20);
	await runDeploymentWorkerUntilIdle(batch);
	res.json({ ok: true, mode: "inline-api" });
};

export const registerDeploymentWorkerRoutes = (app: express.Express) => {
	app.post("/internal/deployment-worker/tick", authorizeDeploymentWorker, (req, res) =>
		void tickHandler(req, res),
	);
	app.get("/internal/deployment-worker/tick", authorizeDeploymentWorker, (req, res) =>
		void tickHandler(req, res),
	);

	app.post(
		"/internal/deployment-worker/claim",
		authorizeDeploymentWorker,
		async (_req, res) => {
			const claimed = await claimDeploymentWorkerJob();
			if (!claimed) {
				res.status(204).send();
				return;
			}
			const plan = await buildPlanForRemoteWorker(
				claimed.job,
				claimed.deploymentId,
				claimed.queueId,
			);
			res.json({
				queueId: claimed.queueId,
				deploymentId: claimed.deploymentId,
				job: claimed.job,
				plan,
			});
		},
	);

	app.get(
		"/internal/deployment-worker/source/:deploymentId",
		authorizeDeploymentWorker,
		async (req, res) => {
			const deploymentId = String(req.params.deploymentId);
			if (!/^[\w-]+$/.test(deploymentId)) {
				res.status(400).json({ error: "invalid deploymentId" });
				return;
			}
			try {
				await ensureStagedDeploymentZip(deploymentId);
			} catch {
				res.status(404).json({ error: "staged source not found" });
				return;
			}
			res.type("application/zip").sendFile(stagedCliZipPath(deploymentId));
		},
	);

	app.post(
		"/internal/deployment-worker/logs",
		authorizeDeploymentWorker,
		async (req, res) => {
			const body = req.body as {
				deploymentId?: string;
				lines?: string[];
				chunk?: string;
			};
			if (!body.deploymentId) {
				res.status(400).json({ error: "missing deploymentId" });
				return;
			}
			const lines = body.lines ?? (body.chunk ? [body.chunk] : []);
			await appendDeploymentLogChunks(body.deploymentId, lines);
			res.json({ ok: true });
		},
	);

	app.post(
		"/internal/deployment-worker/complete",
		authorizeDeploymentWorker,
		async (req, res) => {
			const body = req.body as {
				queueId?: string;
				deploymentId?: string;
				applicationId?: string;
				publish?: Record<string, unknown>;
			};
			if (!body.queueId || !body.deploymentId || !body.publish) {
				res.status(400).json({ error: "missing fields" });
				return;
			}
			if (!body.applicationId?.trim()) {
				res.status(400).json({ error: "missing applicationId" });
				return;
			}
			try {
				await completeDeploymentWorkerJob({
					queueId: body.queueId,
					deploymentId: body.deploymentId,
					applicationId: body.applicationId,
					publish:
						body.publish as import("../utils/tapehost-build/types").DewebPublishResult,
				});
				res.json({ ok: true });
			} catch (err) {
				const message = err instanceof Error ? err.message : String(err);
				console.error("[deployment-worker/complete]", message);
				res.status(500).json({ error: message });
			}
		},
	);

	app.post(
		"/internal/deployment-worker/fail",
		authorizeDeploymentWorker,
		async (req, res) => {
			const body = req.body as {
				queueId?: string;
				deploymentId?: string;
				applicationId?: string;
				message?: string;
			};
			if (!body.queueId || !body.deploymentId || !body.applicationId) {
				res.status(400).json({ error: "missing fields" });
				return;
			}
			await failDeploymentWorkerJob({
				queueId: body.queueId,
				deploymentId: body.deploymentId,
				applicationId: body.applicationId,
				error: new Error(body.message ?? "worker failed"),
			});
			res.json({ ok: true });
		},
	);
};
