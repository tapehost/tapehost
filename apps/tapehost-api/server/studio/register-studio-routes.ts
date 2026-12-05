import { validateRequest } from "@tapehost/server/lib/auth";
import {
	assertUserCanAccessProject,
	findProjectById,
} from "@tapehost/server/services/project";
import type { Express, NextFunction, Request, Response } from "express";
import { wrapAppRouteHandler } from "./app-route-bridge.js";
import { STUDIO_PROJECT_HEADER, studioActorStorage } from "./studio-actor.js";
import * as applyAiCodeStream from "./handlers/apply-ai-code-stream/route.js";
import * as generateAiCodeStream from "./handlers/generate-ai-code-stream/route.js";
import * as executionStream from "./handlers/execution-stream/route.js";

/** Requires a signed-in user and a Studio project in their active organization. */
const studioAuth = async (req: Request, res: Response, next: NextFunction) => {
	const { user, session } = await validateRequest(req);
	if (!user || !session) {
		res.status(401).json({ message: "Unauthorized" });
		return;
	}
	const organizationId =
		"activeOrganizationId" in session ? session.activeOrganizationId : null;
	if (!organizationId) {
		res.status(400).json({ message: "Active organization required" });
		return;
	}
	const projectId = String(req.header(STUDIO_PROJECT_HEADER) ?? "").trim();
	if (!projectId) {
		res.status(400).json({ message: `Missing ${STUDIO_PROJECT_HEADER} header` });
		return;
	}
	try {
		const project = await findProjectById(projectId);
		assertUserCanAccessProject(project, organizationId);
		if (project.sourceType !== "studio") {
			res.status(403).json({ message: "Not a Studio project" });
			return;
		}
	} catch (error) {
		res.status(404).json({
			message: error instanceof Error ? error.message : "Project not found",
		});
		return;
	}
	studioActorStorage.run({ userId: user.id, organizationId, projectId }, next);
};

export const registerStudioRoutes = (app: Express) => {
	app.post(
		"/api/studio/generate-ai-code-stream",
		studioAuth,
		wrapAppRouteHandler(generateAiCodeStream.POST),
	);
	app.post(
		"/api/studio/apply-ai-code-stream",
		studioAuth,
		wrapAppRouteHandler(applyAiCodeStream.POST),
	);
	app.get(
		"/api/studio/execution-stream",
		studioAuth,
		wrapAppRouteHandler(executionStream.GET),
	);
};
