import type { AppRouter } from "@tapehost/app-router";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import {
	loadGlobalCredentials,
	resolveApiUrl,
	resolveCredentialsFromEnv,
} from "./config";

export function hasAuthCredentials(): boolean {
	if (resolveCredentialsFromEnv()?.apiKey) {
		return true;
	}
	return Boolean(loadGlobalCredentials()?.apiKey?.trim());
}

export function resolveApiKey(): string {
	const fromEnv = resolveCredentialsFromEnv()?.apiKey;
	if (fromEnv) {
		return fromEnv;
	}
	const stored = loadGlobalCredentials()?.apiKey;
	if (!stored) {
		throw new Error(
			"Not logged in. Run `tapehost login` or set TAPEHOST_API_KEY.",
		);
	}
	return stored;
}

export function createTapehostClient() {
	const apiUrl = resolveApiUrl();
	const apiKey = resolveApiKey();
	return createTRPCClient<AppRouter>({
		links: [
			httpBatchLink({
				url: `${apiUrl}/api/trpc`,
				headers: () => ({
					"x-api-key": apiKey,
				}),
				transformer: superjson,
			}),
		],
	});
}

export type TapehostClient = ReturnType<typeof createTapehostClient>;