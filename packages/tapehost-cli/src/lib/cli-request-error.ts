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