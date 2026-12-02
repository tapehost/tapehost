import type express from "express";
import { consumeBuilderGeneration } from "../services/builder-usage";

const authorizeStudioInternal = (
	req: express.Request,
	res: express.Response,
	next: express.NextFunction,
) => {
	const token = process.env.TAPEHOST_STUDIO_INTERNAL_TOKEN?.trim();
	if (!token) {
		res.status(503).json({ error: "TAPEHOST_STUDIO_INTERNAL_TOKEN is not configured" });
		return;
	}
	const header = req.headers.authorization ?? "";
	if (header !== `Bearer ${token}`) {
		res.status(401).json({ error: "unauthorized" });
		return;
	}
	next();
};

export const registerStudioInternalRoutes = (app: express.Express) => {
	app.post(
		"/internal/studio/consume-generation",
		authorizeStudioInternal,
		async (req, res) => {
			const organizationId =
				typeof req.body?.organizationId === "string"
					? req.body.organizationId
					: process.env.TAPEHOST_STUDIO_ORGANIZATION_ID?.trim();
			if (!organizationId) {
				res.status(400).json({ error: "organizationId required" });
				return;
			}
			try {
				const quota = await consumeBuilderGeneration(organizationId);
				res.json({ ok: true, quota });
			} catch (err) {
				res.status(403).json({
					error: err instanceof Error ? err.message : String(err),
				});
			}
		},
	);
};