import path from "node:path";
import { TAPEHOST_ORIGINS } from "./production-origins";

declare const __TAPEHOST_DEFAULT_API_URL__: string | undefined;
declare const __TAPEHOST_DEFAULT_WEB_URL__: string | undefined;

export const DEV_API_URL = "http://localhost:4000";
export const DEV_WEB_URL = "http://localhost:5173";

function bakedApiUrl(): string {
	if (typeof __TAPEHOST_DEFAULT_API_URL__ !== "undefined") {
		return __TAPEHOST_DEFAULT_API_URL__;
	}
	return TAPEHOST_ORIGINS.api;
}

function bakedWebUrl(): string {
	if (typeof __TAPEHOST_DEFAULT_WEB_URL__ !== "undefined") {
		return __TAPEHOST_DEFAULT_WEB_URL__;
	}
	return TAPEHOST_ORIGINS.web;
}

const WORKSPACE_CLI_ENTRY = /[/\\]packages[/\\]tapehost-cli[/\\]/;

/** True when running the monorepo workspace CLI (not the published npm global). */
export function isWorkspaceCliEntry(entryPath = process.argv[1]): boolean {
	if (!entryPath?.trim()) {
		return false;
	}
	return WORKSPACE_CLI_ENTRY.test(path.resolve(entryPath));
}

export function isMonorepoDevCli(): boolean {
	const explicit = process.env.TAPEHOST_CLI_DEV?.trim();
	if (explicit === "1") {
		return true;
	}
	if (explicit === "0") {
		return false;
	}
	return isWorkspaceCliEntry();
}

export function isLocalApiUrl(apiUrl: string): boolean {
	return apiUrl.includes("127.0.0.1") || apiUrl.includes("localhost");
}

export function defaultApiUrl(): string {
	if (isMonorepoDevCli()) {
		return DEV_API_URL;
	}
	return bakedApiUrl().replace(/\/$/, "");
}

export function defaultWebUrl(apiUrl: string): string {
	if (isLocalApiUrl(apiUrl)) {
		return DEV_WEB_URL;
	}
	return bakedWebUrl().replace(/\/$/, "");
}