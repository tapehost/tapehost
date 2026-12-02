import type { Express, Request, Response } from "express";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";

const sidecarBase = () => {
	const raw =
		process.env.TAPEHOST_STUDIO_SIDECAR_URL?.trim() ??
		(process.env.NODE_ENV === "development"
			? "http://127.0.0.1:3001"
			: "");
	return raw.replace(/\/$/, "");
};

const proxyRequest = (
	targetUrl: URL,
	req: Request,
	res: Response,
	body: Buffer | undefined,
) => {
	const isHttps = targetUrl.protocol === "https:";
	const lib = isHttps ? httpsRequest : httpRequest;

	const headers = { ...req.headers, host: targetUrl.host };
	delete headers.connection;

	const upstream = lib(
		{
			hostname: targetUrl.hostname,
			port: targetUrl.port || (isHttps ? 443 : 80),
			path: `${targetUrl.pathname}${targetUrl.search}`,
			method: req.method,
			headers,
		},
		(upstreamRes) => {
			res.status(upstreamRes.statusCode ?? 502);
			for (const [key, value] of Object.entries(upstreamRes.headers)) {
				if (value !== undefined && key.toLowerCase() !== "transfer-encoding") {
					res.setHeader(key, value as string | string[]);
				}
			}
			upstreamRes.pipe(res);
		},
	);

	upstream.on("error", (err) => {
		if (!res.headersSent) {
			res.status(503).json({
				error:
					err instanceof Error
						? err.message
						: "Studio sidecar unreachable",
			});
		}
	});

	if (body?.length) {
		upstream.write(body);
	}
	upstream.end();
};

const registerStudioSidecarProxy = (
	app: Express,
	mountPath: string,
	targetPathPrefix: string,
) => {
	app.use(mountPath, (req, res) => {
		const base = sidecarBase();
		if (!base) {
			res.status(503).json({
				error:
					"Studio is not configured. Set TAPEHOST_STUDIO_SIDECAR_URL or run the studio sidecar in development.",
			});
			return;
		}

		const suffix = req.url.startsWith("/") ? req.url : `/${req.url}`;
		const target = new URL(`${base}${targetPathPrefix}${suffix}`);

		const chunks: Buffer[] = [];
		req.on("data", (chunk) => chunks.push(chunk as Buffer));
		req.on("end", () => {
			const body = Buffer.concat(chunks);
			proxyRequest(target, req, res, body.length ? body : undefined);
		});
		req.on("error", () => {
			if (!res.headersSent) res.status(400).end();
		});
	});
};

/** Dev-only: Next sidecar for Studio UI HMR (`pnpm studio:dev`). Not used in production. */
export const registerStudioDevUiProxy = (app: Express) => {
	if (process.env.NODE_ENV !== "development") return;
	if (process.env.TAPEHOST_STUDIO_DEV_UI_SIDECAR === "0") return;
	registerStudioSidecarProxy(app, "/studio", "/studio");
};