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

const authorizeDeploymentWorker = (
	req: express.Request,
	res: express.Response,
	next: express.NextFunction,
) => {
	const token = process.env.DEPLOYMENT_WORKER_TOKEN?.trim();
	if (!token) {
		res.status(503).json({ error: "DEPLOYMENT_WORKER_TOKEN is not configured" });
		return;
	}
	const header = req.headers.authorization ?? "";
	if (header !== `Bearer ${token}`) {
		res.status(401).json({ error: "unauthorized" });
		return;
	}
	next();
};

export const registerDeploymentWorkerRoutes = (app: express.Express) => {
	app.post(
		"/internal/deployment-worker/tick",
		authorizeDeploymentWorker,
		async (_req, res) => {
			if (IS_SERVERLESS && !allowLocalBuildExecutionOnApi()) {
				res.status(503).json({
					error:
						"Inline execution disabled on serverless API; use Go deployment-worker (claim/complete)",
				});
				return;
			}
			const batch = Number(process.env.TAPEHOST_DEPLOYMENT_WORKER_BATCH ?? 20);
			await runDeploymentWorkerUntilIdle(batch);
			res.json({ ok: true, mode: "inline-api" });
		},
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
			if (
				!body.queueId ||
				!body.deploymentId ||
				!body.applicationId ||
				!body.publish
			) {
				res.status(400).json({ error: "missing fields" });
				return;
			}
			await completeDeploymentWorkerJob({
				queueId: body.queueId,
				deploymentId: body.deploymentId,
				applicationId: body.applicationId,
				publish: body.publish as import("../utils/tapehost-build/types").DewebPublishResult,
			});
			res.json({ ok: true });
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