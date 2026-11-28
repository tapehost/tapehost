import type { IncomingMessage, ServerResponse } from "node:http";
import "../src/load-env.js";
import { getPreparedApp } from "../src/app.js";

export default async function handler(
	req: IncomingMessage,
	res: ServerResponse,
) {
	const app = await getPreparedApp();
	app(req as IncomingMessage & { url?: string }, res);
}
