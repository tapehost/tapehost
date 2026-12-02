import type { AppRouter } from "@tapehost/app-router";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import {
  loadCliSession,
  resolveCredentialsFromEnv,
} from "./config";
import { defaultApiUrl } from "./defaults";

export const TAPEHOST_ORG_SLUG_HEADER = "x-tapehost-org-slug";

export function resolveApiKey(): string {
  const fromEnv = resolveCredentialsFromEnv()?.apiKey;
  if (fromEnv) {
    return fromEnv;
  }
  const stored = loadCliSession()?.apiKey;
  if (!stored) {
    throw new Error(
      "Not logged in. Run `tapehost login` or set TAPEHOST_API_KEY.",
    );
  }
  return stored;
}

export function hasAuthCredentials(): boolean {
  if (resolveCredentialsFromEnv()?.apiKey) {
    return true;
  }
  return Boolean(loadCliSession()?.apiKey?.trim());
}

export type TapehostClientOptions = {
  apiUrl: string;
  apiKey: string;
  orgSlug?: string;
};

export function createTapehostClient(options?: TapehostClientOptions) {
  const apiUrl = (
    options?.apiUrl ||
    process.env.TAPEHOST_API_URL?.trim()?.replace(/\/$/, "") ||
    loadCliSession()?.apiUrl ||
    defaultApiUrl()
  ).replace(/\/$/, "");
  const apiKey =
    options?.apiKey ||
    resolveCredentialsFromEnv()?.apiKey ||
    loadCliSession()?.apiKey;
  if (!apiKey?.trim()) {
    throw new Error(
      "Not logged in. Run `tapehost login` or set TAPEHOST_API_KEY.",
    );
  }
  const orgSlug = options?.orgSlug?.trim();
  return createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url: `${apiUrl}/api/trpc`,
        headers: () => {
          const headers: Record<string, string> = {
            "x-api-key": apiKey.trim(),
          };
          if (orgSlug) {
            headers[TAPEHOST_ORG_SLUG_HEADER] = orgSlug;
          }
          return headers;
        },
        transformer: superjson,
      }),
    ],
  });
}

export type TapehostClient = ReturnType<typeof createTapehostClient>;