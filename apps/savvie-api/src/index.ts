import "./load-env.js";
import http from "node:http";
import { auth } from "../server/lib/auth.js";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import express from "express";
import {
	registerNextApiRoutes,
	registerOpenApiRoutes,
} from "./next-api/register-routes.js";
import { isHttpsRequest, secureSetCookie } from "./secure-cookies.js";
import { trpcMiddleware } from "./trpc.js";
import { attachWebSocketServers } from "./wss.js";

import { IS_MANAGED_CLOUD } from "../server/constants/index.js";
import { IS_SERVERLESS } from "../server/runtime/serverless.js";
import { getPlatformGithubConfig } from "../server/utils/platform-github.js";
import { getPublicAppUrl } from "../server/utils/public-app-url.js";

const port = Number(process.env.SAVVIE_API_PORT ?? 4000);
const host = process.env.SAVVIE_API_HOST ?? "127.0.0.1";

const app = express();
app.use(cors({ origin: true, credentials: true }));

import { registerDeploymentWorkerRoutes } from "../server/internal/deployment-worker-routes.js";
import { registerOperatorSigningRoutes } from "../server/internal/operator-signing-routes.js";
import { testnetRpcProxy } from "../server/utils/testnet-rpc-proxy.js";

app.post(
	"/testnet-rpc",
	express.json({ limit: "1mb" }),
	(req, res) => void testnetRpcProxy(req, res),
);

const nodeAuthHandler = toNodeHandler(auth.handler);

app.use("/api/auth", (req, res) => {
	if (isHttpsRequest(req.headers["x-forwarded-proto"])) {
		const setHeader = res.setHeader.bind(res);
		res.setHeader = (name, value) =>
			String(name).toLowerCase() === "set-cookie"
				? setHeader(name, secureSetCookie(value as string | readonly string[]))
				: setHeader(name, value);
	}

	void nodeAuthHandler(req, res);
});

app.get("/health", (_req, res) => {
	res.json({
		ok: true,
		mode: "serverless",
		auth: true,
		runtime: process.env.SAVVIE_RUNTIME ?? null,
	});
});

const server = http.createServer(app);
attachWebSocketServers(server);

const start = async () => {
	await registerNextApiRoutes(app);
	app.use(express.json({ limit: "25mb" }));
	registerDeploymentWorkerRoutes(app);
	registerOperatorSigningRoutes(app);
	app.use("/api/trpc", trpcMiddleware);
	registerOpenApiRoutes(app);

	if (!IS_MANAGED_CLOUD && !IS_SERVERLESS) {
		const { startDeploymentWorker } = await import(
			"../server/queues/queueSetup.js"
		);
		console.log("Starting in-memory deployment worker");
		await startDeploymentWorker();
	}
	if (IS_SERVERLESS) {
		console.log(
			"Serverless: queue on API; Go deployment-worker via DEPLOYMENT_WORKER_URL; build via SAVVIE_BUILD_WORKER_URL",
		);
	}

	server.listen(port, host, () => {
		console.log(`savvie-api http://${host}:${port}`);
		console.log(`  BETTER_AUTH_URL=${process.env.BETTER_AUTH_URL ?? "(unset)"}`);
		console.log(`  SAVVIE_RUNTIME=${process.env.SAVVIE_RUNTIME ?? "(unset)"}`);
		if (getPlatformGithubConfig()) {
			const publicUrl = getPublicAppUrl();
			if (publicUrl) {
				console.log(
					`  GitHub App setup URL (register on github.com): ${publicUrl}/api/providers/github/setup`,
				);
				console.log(
					`  Legacy setup URL also supported: ${publicUrl}/api/v1/github/installations/callback`,
				);
			}
		}
	});
};

void start();