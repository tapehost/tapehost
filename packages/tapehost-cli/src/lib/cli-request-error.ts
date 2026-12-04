import * as p from "@clack/prompts";
import { TRPCClientError } from "@trpc/client";
import { loadProjectLink, resolveApiUrl } from "./config";
import { isLocalApiUrl, isMonorepoDevCli } from "./defaults";

function errorCauseChain(error: unknown): Error[] {
  const chain: Error[] = [];
  let current: unknown = error;
  while (current instanceof Error) {
    chain.push(current);
    current = current.cause;
  }
  return chain;
}

export function isUnreachableApiError(error: unknown): boolean {
  if (error instanceof TRPCClientError) {
    const chain = errorCauseChain(error);
    const text = chain.map((e) => e.message).join("\n");
    if (
      /fetch failed|Failed to fetch|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET/i.test(
        text,
      )
    ) {
      return true;
    }
  }
  const chain = errorCauseChain(error);
  if (chain.length === 0) {
    const text = String(error);
    return /fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET/i.test(
      text,
    );
  }
  const text = chain.map((e) => `${e.message}\n${e.stack ?? ""}`).join("\n");
  return /fetch failed|Failed to fetch|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET/i.test(
    text,
  );
}

export function reportUnreachableApi(apiUrl = resolveApiUrl()): void {
  p.log.message("Could not reach the Tapehost API.");
  p.log.info(`API: ${apiUrl}`);
  if (isLocalApiUrl(apiUrl)) {
    if (isMonorepoDevCli()) {
      p.log.info(
        "Start the local API (tapehost-api on port 4000), then try again.",
      );
    } else {
      p.log.info(
        "Your session points at a local API. Run `tapehost login` to use testnet, or start the local API.",
      );
    }
  } else {
    p.log.info("Check your connection and try again.");
  }
  p.outro("");
}

function isGenericUnauthorized(error: unknown): boolean {
  if (!(error instanceof TRPCClientError)) {
    return false;
  }
  const code = error.data?.code;
  if (code === "UNAUTHORIZED") {
    const message = error.message?.trim() ?? "";
    return !message || message === "UNAUTHORIZED";
  }
  return false;
}

export function handleUnauthorizedError(
  error: unknown,
  cwd = process.cwd(),
): boolean {
  if (!isGenericUnauthorized(error)) {
    return false;
  }
  const linkedOrg = loadProjectLink(cwd)?.orgSlug?.trim();
  p.log.message("API request was not authorized.");
  if (linkedOrg) {
    p.log.info(
      `A stale org in .tapehost/project.json (“${linkedOrg}”) may be overriding the API default. Remove or fix it, pass \`--org <slug>\` from \`tapehost orgs list\`, or run account commands like \`tapehost operator\` from a directory without .tapehost/.`,
    );
  } else if (process.env.TAPEHOST_ORG?.trim()) {
    p.log.info(
      `TAPEHOST_ORG is set to “${process.env.TAPEHOST_ORG.trim()}”. Unset it or use a slug from \`tapehost orgs list\`.`,
    );
  } else {
    p.log.info("Run `tapehost login` to refresh credentials.");
  }
  p.outro("");
  return true;
}

export function handleRequestError(error: unknown, apiUrl?: string): boolean {
  if (!isUnreachableApiError(error)) {
    return false;
  }
  reportUnreachableApi(apiUrl ?? resolveApiUrl());
  return true;
}

function projectAccessMessage(error: unknown): boolean {
  if (error instanceof TRPCClientError) {
    return error.message.includes("You do not have access to this project");
  }
  return (
    error instanceof Error &&
    error.message.includes("You do not have access to this project")
  );
}

export function handleProjectAccessError(error: unknown): boolean {
  if (!projectAccessMessage(error)) {
    return false;
  }
  const link = loadProjectLink();
  p.log.message("This project is not in the active organization.");
  if (link?.orgSlug) {
    p.log.info(
      `Try \`tapehost link --org ${link.orgSlug}\` to refresh the link file, or pass \`--org ${link.orgSlug}\`.`,
    );
  } else {
    p.log.info(
      "Run `tapehost orgs list`, then `tapehost link --org <slug>` and try again.",
    );
  }
  p.outro("");
  return true;
}
