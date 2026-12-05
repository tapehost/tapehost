import type { Express, NextFunction, Request, Response } from "express";
import { runHeadlessStudioE2e } from "@/server/services/studio-headless-e2e";
import { kickStudioExecution } from "@/server/studio/lib/studio-execution-runner";

const authorizeStudioExecutionWorker = (
	req: Request,
	res: Response,
	next: NextFunction,
) => {
	const expected = process.env.DEPLOYMENT_WORKER_TOKEN?.trim();
	if (!expected) {
		res.status(503).json({ message: "DEPLOYMENT_WORKER_TOKEN not configured" });
		return;
	}
	const header = req.header("authorization") ?? "";
	const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
	if (token !== expected) {
		res.status(401).json({ message: "Unauthorized" });
		return;
	}
	next();
};

export const registerStudioExecutionWorkerRoutes = (app: Express) => {
	app.post(
		"/internal/studio-execution/run/:executionId",
		authorizeStudioExecutionWorker,
		(req, res) => {
			const executionId = String(req.params.executionId ?? "").trim();
			if (!executionId) {
				res.status(400).json({ message: "executionId required" });
				return;
			}
			kickStudioExecution(executionId);
			res.json({ ok: true, executionId });
		},
	);

	app.post(
		"/internal/studio-execution/headless-e2e",
		authorizeStudioExecutionWorker,
		(req, res) => {
			void (async () => {
				try {
					const prompt =
						typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
					if (!prompt) {
						res.status(400).json({ message: "prompt is required" });
						return;
					}
					const projectId =
						typeof req.body?.projectId === "string"
							? req.body.projectId.trim()
							: undefined;
					const chatId =
						typeof req.body?.chatId === "string" ? req.body.chatId.trim() : undefined;
					const timeoutMs =
						typeof req.body?.timeoutMs === "number"
							? req.body.timeoutMs
							: undefined;
					const result = await runHeadlessStudioE2e({
						prompt,
						projectId,
						chatId,
						timeoutMs,
					});
					res.json(result);
				} catch (error) {
					res.status(500).json({
						message: error instanceof Error ? error.message : "headless-e2e failed",
					});
				}
			})();
		},
	);
};