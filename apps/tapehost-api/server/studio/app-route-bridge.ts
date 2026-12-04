import { NextRequest } from "next/server";
import type { NextRequest as NextRequestType } from "next/server";
import type { Request, RequestHandler, Response } from "express";

export type AppRouteHandler = (
	request: NextRequestType,
) => Promise<globalThis.Response> | globalThis.Response;

const createNextRequest = (req: Request, signal: AbortSignal): NextRequest => {
	const url = `${req.protocol}://${req.get("host") ?? "localhost"}${req.originalUrl}`;
	const headers = new Headers();
	for (const [key, value] of Object.entries(req.headers)) {
		if (value === undefined) continue;
		if (Array.isArray(value)) {
			for (const v of value) headers.append(key, v);
		} else {
			headers.set(key, value);
		}
	}

	let body: BodyInit | undefined;
	if (req.method !== "GET" && req.method !== "HEAD") {
		const raw = (req as Request & { rawBody?: string }).rawBody;
		if (raw !== undefined) {
			body = raw;
		} else if (req.body !== undefined && req.body !== null) {
			body =
				typeof req.body === "string" ? req.body : JSON.stringify(req.body);
			if (!headers.has("content-type")) {
				headers.set("content-type", "application/json");
			}
		}
	}

	return new NextRequest(url, { method: req.method, headers, body, signal });
};

const pipeWebResponse = async (
	res: Response,
	webResponse: globalThis.Response,
) => {
	res.status(webResponse.status);
	for (const [key, value] of webResponse.headers.entries()) {
		if (key.toLowerCase() === "transfer-encoding") continue;
		res.setHeader(key, value);
	}

	if (!webResponse.body) {
		res.end();
		return;
	}

	const reader = webResponse.body.getReader();
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			res.write(Buffer.from(value));
		}
	} finally {
		res.end();
	}
};

export const wrapAppRouteHandler = (handler: AppRouteHandler): RequestHandler => {
	return (req, res) => {
		void (async () => {
			try {
				// request.signal aborts when the client leaves mid-stream (reload, navigation, closed tab);
				// handlers keep running and use it to finish the work server-side.
				const clientGone = new AbortController();
				res.on("close", () => {
					if (!res.writableFinished) clientGone.abort();
				});
				const nextReq = createNextRequest(req, clientGone.signal);
				const webResponse = await handler(nextReq);
				await pipeWebResponse(res, webResponse);
			} catch (error) {
				if (!res.headersSent) {
					res.status(500).json({
						error:
							error instanceof Error
								? error.message
								: "Studio route failed",
					});
				}
			}
		})();
	};
};