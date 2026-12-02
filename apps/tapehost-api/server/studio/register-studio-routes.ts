import { validateRequest } from "@tapehost/server/lib/auth";
import type { Express, Request, Response } from "express";
import {
	type AppRouteHandler,
	wrapAppRouteHandler,
} from "./app-route-bridge.js";

import * as applyAiCode from "./handlers/apply-ai-code/route.js";
import * as applyAiCodeStream from "./handlers/apply-ai-code-stream/route.js";
import * as analyzeEditIntent from "./handlers/analyze-edit-intent/route.js";
import * as checkViteErrors from "./handlers/check-vite-errors/route.js";
import * as clearViteErrorsCache from "./handlers/clear-vite-errors-cache/route.js";
import * as conversationState from "./handlers/conversation-state/route.js";
import * as createAiSandbox from "./handlers/create-ai-sandbox/route.js";
import * as createAiSandboxV2 from "./handlers/create-ai-sandbox-v2/route.js";
import * as createZip from "./handlers/create-zip/route.js";
import * as detectAndInstallPackages from "./handlers/detect-and-install-packages/route.js";
import * as exportProjectFiles from "./handlers/export-project-files/route.js";
import * as extractBrandStyles from "./handlers/extract-brand-styles/route.js";
import * as generateAiCodeStream from "./handlers/generate-ai-code-stream/route.js";
import * as getSandboxFiles from "./handlers/get-sandbox-files/route.js";
import * as installPackages from "./handlers/install-packages/route.js";
import * as installPackagesV2 from "./handlers/install-packages-v2/route.js";
import * as killSandbox from "./handlers/kill-sandbox/route.js";
import * as monitorViteLogs from "./handlers/monitor-vite-logs/route.js";
import * as reportViteError from "./handlers/report-vite-error/route.js";
import * as restartVite from "./handlers/restart-vite/route.js";
import * as runCommand from "./handlers/run-command/route.js";
import * as runCommandV2 from "./handlers/run-command-v2/route.js";
import * as sandboxLogs from "./handlers/sandbox-logs/route.js";
import * as sandboxStatus from "./handlers/sandbox-status/route.js";
import * as scrapeScreenshot from "./handlers/scrape-screenshot/route.js";
import * as scrapeUrlEnhanced from "./handlers/scrape-url-enhanced/route.js";
import * as scrapeWebsite from "./handlers/scrape-website/route.js";
import * as search from "./handlers/search/route.js";

type Method = "get" | "post" | "delete";

const studioAuth = async (req: Request, res: Response, next: () => void) => {
	if (process.env.TAPEHOST_STUDIO_SKIP_AUTH === "1") {
		next();
		return;
	}
	const { user, session } = await validateRequest(req);
	if (!user || !session) {
		res.status(401).json({ message: "Unauthorized" });
		return;
	}
	next();
};

const mount = (
	app: Express,
	method: Method,
	path: string,
	handler: AppRouteHandler | undefined,
) => {
	if (!handler) return;
	const wrapped = wrapAppRouteHandler(handler);
	app[method](path, studioAuth, wrapped);
};

export const registerStudioRoutes = (app: Express) => {
	mount(app, "post", "/api/studio/apply-ai-code", applyAiCode.POST);
	mount(app, "post", "/api/studio/apply-ai-code-stream", applyAiCodeStream.POST);
	mount(app, "post", "/api/studio/analyze-edit-intent", analyzeEditIntent.POST);
	mount(app, "get", "/api/studio/check-vite-errors", checkViteErrors.GET);
	mount(
		app,
		"post",
		"/api/studio/clear-vite-errors-cache",
		clearViteErrorsCache.POST,
	);
	mount(app, "get", "/api/studio/conversation-state", conversationState.GET);
	mount(app, "post", "/api/studio/conversation-state", conversationState.POST);
	mount(
		app,
		"delete",
		"/api/studio/conversation-state",
		conversationState.DELETE,
	);
	mount(app, "post", "/api/studio/create-ai-sandbox", createAiSandbox.POST);
	mount(
		app,
		"post",
		"/api/studio/create-ai-sandbox-v2",
		createAiSandboxV2.POST,
	);
	mount(app, "post", "/api/studio/create-zip", createZip.POST);
	mount(
		app,
		"post",
		"/api/studio/detect-and-install-packages",
		detectAndInstallPackages.POST,
	);
	mount(
		app,
		"post",
		"/api/studio/export-project-files",
		exportProjectFiles.POST,
	);
	mount(
		app,
		"post",
		"/api/studio/extract-brand-styles",
		extractBrandStyles.POST,
	);
	mount(
		app,
		"post",
		"/api/studio/generate-ai-code-stream",
		generateAiCodeStream.POST,
	);
	mount(app, "get", "/api/studio/get-sandbox-files", getSandboxFiles.GET);
	mount(app, "post", "/api/studio/install-packages", installPackages.POST);
	mount(app, "post", "/api/studio/install-packages-v2", installPackagesV2.POST);
	mount(app, "post", "/api/studio/kill-sandbox", killSandbox.POST);
	mount(app, "get", "/api/studio/monitor-vite-logs", monitorViteLogs.GET);
	mount(app, "post", "/api/studio/report-vite-error", reportViteError.POST);
	mount(app, "post", "/api/studio/restart-vite", restartVite.POST);
	mount(app, "post", "/api/studio/run-command", runCommand.POST);
	mount(app, "post", "/api/studio/run-command-v2", runCommandV2.POST);
	mount(app, "get", "/api/studio/sandbox-logs", sandboxLogs.GET);
	mount(app, "get", "/api/studio/sandbox-status", sandboxStatus.GET);
	mount(app, "post", "/api/studio/scrape-screenshot", scrapeScreenshot.POST);
	mount(
		app,
		"post",
		"/api/studio/scrape-url-enhanced",
		scrapeUrlEnhanced.POST,
	);
	mount(app, "post", "/api/studio/scrape-website", scrapeWebsite.POST);
	mount(app, "post", "/api/studio/search", search.POST);
};