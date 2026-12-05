import type { Express, NextFunction, Request, Response } from "express";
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
};