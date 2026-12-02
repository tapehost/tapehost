import * as p from "@clack/prompts";
import { TRPCClientError } from "@trpc/client";
import { resolveApiUrl } from "./config";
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
		if (/fetch failed|Failed to fetch|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET/i.test(text)) {
			return true;
		}
	}
	const chain = errorCauseChain(error);
	if (chain.length === 0) {
		const text = String(error);
		return /fetch failed|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET/i.test(text);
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

export function handleRequestError(error: unknown, apiUrl?: string): boolean {
	if (!isUnreachableApiError(error)) {
		return false;
	}
	reportUnreachableApi(apiUrl ?? resolveApiUrl());
	return true;
}