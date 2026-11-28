import pino from "pino";
import { IS_SERVERLESS } from "../runtime/serverless.js";

export const logger =
	IS_SERVERLESS || Boolean(process.env.VERCEL)
		? pino({ level: process.env.LOG_LEVEL ?? "info" })
		: pino({
				transport: {
					target: "pino-pretty",
					options: {
						colorize: true,
						levelFirst: false,
					},
				},
			});
