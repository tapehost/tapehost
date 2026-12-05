import "./load-env.js";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import express, { type Express } from "express";
import {
	registerNextApiRoutes,
	registerOpenApiRoutes,
} from "./next-api/register-routes.js";
import { isHttpsRequest, secureSetCookie } from "./secure-cookies.js";
import { trpcMiddleware } from "./trpc.js";
import { auth } from "../server/lib/auth.js";
import { IS_SERVERLESS } from "../server/runtime/serverless.js";
import { registerDeploymentWorkerRoutes } from "../server/internal/deployment-worker-routes.js";
import { registerStudioExecutionWorkerRoutes } from "../server/internal/studio-execution-routes.js";
import { registerOperatorSigningRoutes } from "../server/internal/operator-signing-routes.js";
import { registerCliDeviceRoutes } from "../server/internal/cli-device-routes.js";
import { registerCliDeployRoutes } from "../server/internal/cli-deploy-routes.js";
import { registerStudioRoutes } from "../server/studio/register-studio-routes.js";
import { mainnetRpcProxy } from "../server/utils/mainnet-rpc-proxy.js";
import { testnetRpcProxy } from "../server/utils/testnet-rpc-proxy.js";

const corsOrigin: cors.CorsOptions["origin"] = (origin, cb) => {
	if (!origin) {
		cb(null, true);
		return;
	}
	const allow = process.env.TAPEHOST_PUBLIC_URL?.trim();
	if (!IS_SERVERLESS || !allow) {
		cb(null, true);
		return;
	}
	try {
		const allowed = new URL(allow).origin;
		cb(null, origin === allowed);
	} catch {
		cb(null, false);
	}
};

export const createExpressApp = (): Express => {
	const app = express();
	// One line per request except the polled tRPC queries.
	app.use((req, res, next) => {
		if (req.method === "GET" && req.originalUrl.startsWith("/api/trpc")) {
			return next();
		}
		const startedAt = Date.now();
		res.on("close", () =>
			console.log(
				`[http] ${req.method} ${req.originalUrl.slice(0, 120)} ${res.statusCode} ${Date.now() - startedAt}ms`,
			),
		);
		next();
	});
	app.use(cors({ origin: corsOrigin, credentials: true }));

	app.post(
		"/testnet-rpc",
		express.json({ limit: "1mb" }),
		(req, res) => void testnetRpcProxy(req, res),
	);

	app.post(
		"/mainnet-rpc",
		express.json({ limit: "1mb" }),
		(req, res) => void mainnetRpcProxy(req, res),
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
			mode: IS_SERVERLESS ? "serverless" : "listen",
			auth: true,
			runtime: process.env.TAPEHOST_RUNTIME ?? null,
		});
	});

	return app;
};

let prepared: Promise<Express> | null = null;

export const prepareApp = async (app: Express): Promise<Express> => {
	await registerNextApiRoutes(app);
	registerCliDeployRoutes(app);
	app.use(express.json({ limit: "25mb" }));
	registerDeploymentWorkerRoutes(app);
	registerOperatorSigningRoutes(app);
	registerCliDeviceRoutes(app);
	registerStudioRoutes(app);
	registerStudioExecutionWorkerRoutes(app);
	// Log every tRPC mutation (not the polled queries) with its duration, plus any request that never finishes.
	app.use("/api/trpc", (req, res, next) => {
		if (req.method !== "POST") return next();
		const startedAt = Date.now();
		console.log(`[trpc] -> ${req.originalUrl}`);
		const pending = setInterval(
			() =>
				console.warn(
					`[trpc] still pending after ${Date.now() - startedAt}ms ${req.originalUrl}`,
				),
			10_000,
		);
		res.on("close", () => {
			clearInterval(pending);
			console.log(
				`[trpc] <- ${req.originalUrl} ${res.statusCode} ${Date.now() - startedAt}ms`,
			);
		});
		next();
	});
	app.use("/api/trpc", trpcMiddleware);
	registerOpenApiRoutes(app);
	return app;
};

export const getPreparedApp = (): Promise<Express> => {
	if (!prepared) {
		prepared = prepareApp(createExpressApp());
	}
	return prepared;
};
