import {
	OPENAPI_MAX_JSON_BODY_SIZE,
	OPENAPI_MAX_UPLOAD_SIZE,
	validateRequest,
} from "@tapehost/server";
import { createOpenApiExpressMiddleware } from "@tapehost/trpc-openapi";
import type { Express, Request, Response } from "express";
import express from "express";
import { appRouter } from "../../server/api/root.js";
import { createTRPCContext } from "../../server/api/trpc.js";
import { wrapNextHandler } from "./wrap-next-handler.js";

import deployGithubHandler from "./pages/deploy/github.js";
import devGithubAppConvertHandler from "./pages/dev/github-app-convert.js";
import healthHandler from "./pages/health.js";
import githubSetupHandler from "./pages/providers/github/setup.js";
import githubWebhookHandler from "./pages/providers/github/webhook.js";
import giteaAuthorizeHandler from "./pages/providers/gitea/authorize.js";
import giteaCallbackHandler from "./pages/providers/gitea/callback.js";
import giteaHelperHandler from "./pages/providers/gitea/helper.js";
import gitlabAuthorizeHandler from "./pages/providers/gitlab/authorize.js";
import gitlabCallbackHandler from "./pages/providers/gitlab/callback.js";
import stripeWebhookHandler from "./pages/stripe/webhook.js";

const openApiMiddleware = createOpenApiExpressMiddleware({
	router: appRouter,
	createContext: createTRPCContext,
	maxBodySize: OPENAPI_MAX_JSON_BODY_SIZE,
	onError:
		process.env.NODE_ENV === "development"
			? ({ path, error }: { path: string | undefined; error: Error }) => {
					console.error(
						`OpenAPI failed on ${path ?? "<no-path>"}: ${error.message}`,
					);
				}
			: undefined,
});

const openApiGate = async (req: Request, res: Response, next: () => void) => {
	const result = await validateRequest(req);

	if ("rateLimited" in result && result.rateLimited) {
		const { retryAfterSeconds } = result.rateLimited;
		if (retryAfterSeconds) {
			res.setHeader("Retry-After", retryAfterSeconds);
		}
		res.status(429).json({ message: "Rate limit exceeded" });
		return;
	}

	const { session, user } = result;

	if (!user || !session) {
		res.status(401).json({ message: "Unauthorized" });
		return;
	}

	const contentLength = Number(req.headers["content-length"]);
	const isMultipart = req.headers["content-type"]?.startsWith(
		"multipart/form-data",
	);

	if (isMultipart && !Number.isFinite(contentLength)) {
		res.status(411).json({ message: "Content-Length required" });
		return;
	}

	const limit = isMultipart
		? OPENAPI_MAX_UPLOAD_SIZE
		: OPENAPI_MAX_JSON_BODY_SIZE;

	if (Number.isFinite(contentLength) && contentLength > limit) {
		res.status(413).json({ message: "Payload too large" });
		return;
	}

	next();
};

export const registerNextApiRoutes = async (app: Express) => {
	const connectHandler = (await import("./pages/connect/[token].js")).default;
	const deployComposeHandler = (
		await import("./pages/deploy/compose/[refreshToken].js")
	).default;
	const deployRefreshHandler = (
		await import("./pages/deploy/[refreshToken].js")
	).default;

	app.get("/api/health", wrapNextHandler(healthHandler));

	app.post(
		"/api/stripe/webhook",
		express.raw({ type: "application/json" }),
		wrapNextHandler(stripeWebhookHandler),
	);

	app.use(
		express.json({
			limit: "25mb",
			verify: (req, _res, buf) => {
				(req as express.Request & { rawBody?: string }).rawBody =
					buf.toString("utf8");
			},
		}),
	);

	app.post("/api/deploy/github", wrapNextHandler(deployGithubHandler));
	app.all(
		"/api/deploy/compose/:refreshToken",
		wrapNextHandler(deployComposeHandler),
	);
	app.all("/api/deploy/:refreshToken", wrapNextHandler(deployRefreshHandler));

	app.get("/api/connect/:token", wrapNextHandler(connectHandler));

	app.all("/api/providers/github/setup", wrapNextHandler(githubSetupHandler));
	/** Same handler — GitHub App Setup URL from tapehost-platform / legacy docs. */
	app.all(
		"/api/v1/github/installations/callback",
		wrapNextHandler(githubSetupHandler),
	);
	app.post(
		"/api/providers/github/webhook",
		wrapNextHandler(githubWebhookHandler),
	);

	app.all(
		"/api/providers/gitea/authorize",
		wrapNextHandler(giteaAuthorizeHandler),
	);
	app.all("/api/providers/gitea/callback", wrapNextHandler(giteaCallbackHandler));
	app.get("/api/providers/gitea/helper", wrapNextHandler(giteaHelperHandler));

	app.all(
		"/api/providers/gitlab/authorize",
		wrapNextHandler(gitlabAuthorizeHandler),
	);
	app.all(
		"/api/providers/gitlab/callback",
		wrapNextHandler(gitlabCallbackHandler),
	);

	app.all(
		"/api/dev/github-app-convert",
		wrapNextHandler(devGithubAppConvertHandler),
	);
};

export const registerOpenApiRoutes = (app: Express) => {
	app.use("/api", openApiGate, openApiMiddleware);
};