import type { Express, Request, Response } from "express";
import express from "express";
import { TRPCError } from "@trpc/server";
import { validateRequest } from "../lib/auth";
import { findApplicationById } from "../services/application";
import { findDeploymentById } from "../services/deployment";
import {
	assertUserCanAccessProject,
	findProjectById,
} from "@tapehost/server/services/project";
import {
	assertValidCliZipBuffer,
	cliSourceMaxBytes,
	writeStagedCliZip,
} from "../services/cli-source-staging";
import { checkServicePermissionAndAccess } from "@tapehost/server/services/permission";

const upload = express.raw({
	type: "application/zip",
	limit: cliSourceMaxBytes(),
});

async function apiKeyContext(req: Request) {
	const resolved = await validateRequest(req);
	if (!resolved.session || !resolved.user) {
		return null;
	}
	return { session: resolved.session, user: resolved.user };
}

export function registerCliDeployRoutes(app: Express) {
	app.put(
		"/api/cli/deploy/:deploymentId/source",
		upload,
		async (req, res) => {
			const ctx = await apiKeyContext(req);
			if (!ctx) {
				res.status(401).json({ message: "Unauthorized" });
				return;
			}
			const deploymentId = String(req.params.deploymentId ?? "").trim();
			if (!deploymentId) {
				res.status(400).json({ message: "Missing deploymentId" });
				return;
			}
			const body = req.body;
			if (!Buffer.isBuffer(body) || body.length === 0) {
				res.status(400).json({ message: "Empty body; send application/zip" });
				return;
			}
			try {
				const deployment = await findDeploymentById(deploymentId);
				if (deployment.status !== "queued") {
					res.status(409).json({
						message: "Deployment is not waiting for source upload",
					});
					return;
				}
				if (deployment.projectId) {
					const project = await findProjectById(deployment.projectId);
					if (project.sourceType !== "cli") {
						res.status(409).json({
							message: "This project does not use CLI source uploads",
						});
						return;
					}
					assertUserCanAccessProject(
						project,
						ctx.user.id,
						ctx.session.activeOrganizationId,
					);
				} else if (deployment.applicationId) {
					const application = await findApplicationById(
						deployment.applicationId,
					);
					if (application.sourceType !== "cli") {
						res.status(409).json({
							message: "This application does not use CLI source uploads",
						});
						return;
					}
					await checkServicePermissionAndAccess(ctx, application.applicationId, {
						deployment: ["create"],
					});
				} else {
					res.status(404).json({ message: "Deployment not found" });
					return;
				}
				await assertValidCliZipBuffer(body);
				await writeStagedCliZip(deploymentId, body);
				res.json({ ok: true, deploymentId, bytes: body.length });
			} catch (error) {
				if (error instanceof TRPCError) {
					res.status(error.code === "UNAUTHORIZED" ? 401 : 400).json({
						message: error.message,
					});
					return;
				}
				console.error("cli deploy upload", error);
				res.status(400).json({
					message: error instanceof Error ? error.message : "Upload failed",
				});
			}
		},
	);
}