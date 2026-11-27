import {
	createWSClient,
	httpBatchLink,
	httpLink,
	splitLink,
	wsLink,
} from "@trpc/client";
import { createTRPCReact } from "@trpc/react-query";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import superjson from "superjson";
import type { AppRouter } from "@/server/api/root";

const getBaseUrl = () => {
	if (typeof window !== "undefined") return "";
	return `http://localhost:${import.meta.env.VITE_API_PORT ?? 4000}`;
};

const getWsUrl = () => {
	if (typeof window === "undefined") return null;

	const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
	const host = window.location.host;

	return `${protocol}//${host}/drawer-logs`;
};

let wsClientSingleton: ReturnType<typeof createWSClient> | null = null;

const getOrCreateWSClient = () => {
	if (typeof window === "undefined") return null;

	if (!wsClientSingleton) {
		wsClientSingleton = createWSClient({
			url: getWsUrl()!,
			lazy: { enabled: true, closeMs: 3000 },
			retryDelayMs: () => 3000,
		});
	}

	return wsClientSingleton;
};

const buildLinks = () => {
	const wsClient = getOrCreateWSClient();

	return [
		splitLink({
			condition: (op) => op.type === "subscription",
			true: wsLink({
				client: wsClient!,
				transformer: superjson,
			}),
			false: splitLink({
				condition: (op) =>
					op.input instanceof FormData || op.context.skipBatch === true,
				true: httpLink({
					url: `${getBaseUrl()}/api/trpc`,
					transformer: superjson,
				}),
				false: httpBatchLink({
					url: `${getBaseUrl()}/api/trpc`,
					transformer: superjson,
				}),
			}),
		}),
	];
};

export const api = createTRPCReact<AppRouter>();

export const createTrpcClient = () => api.createClient({ links: buildLinks() });

export type RouterInputs = inferRouterInputs<AppRouter>;
export type RouterOutputs = inferRouterOutputs<AppRouter>;