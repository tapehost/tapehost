import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "../server/api/root.js";
import { createTRPCContext } from "../server/api/trpc.js";

export const trpcMiddleware = createExpressMiddleware({
	router: appRouter,
	createContext: ({ req, res }) => createTRPCContext({ req, res }),
	onError:
		process.env.NODE_ENV === "development"
			? ({ path, error }) => {
					if (error.code === "UNAUTHORIZED") {
						return;
					}
					console.error(`tRPC failed on ${path ?? "<no-path>"}: ${error.message}`);
				}
			: undefined,
});