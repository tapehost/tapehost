/** Sync host strings with config/tapehost-production-origins.json */
export const TAPEHOST_ORIGINS = {
	web: "https://tapehost.com",
	api: "https://api.tapehost.com",
	browser: "https://browser.tapehost.com",
	docs: "https://docs.tapehost.com",
} as const;

export const TAPEHOST_WEB_ORIGIN = TAPEHOST_ORIGINS.web;
export const TAPEHOST_API_ORIGIN = TAPEHOST_ORIGINS.api;
export const TAPEHOST_BROWSER_ORIGIN = TAPEHOST_ORIGINS.browser;
export const TAPEHOST_DOCS_ORIGIN = TAPEHOST_ORIGINS.docs;

export type EnvLike = Record<string, string | undefined>;

export function trimOrigin(url: string | undefined): string {
	if (!url?.trim()) {
		return "";
	}
	return url.trim().replace(/\/+$/, "");
}

function joinPath(origin: string, path: string): string {
	const segment = path.startsWith("/") ? path : `/${path}`;
	return `${origin}${segment}`;
}

export function webUrl(path: string): string {
	return joinPath(TAPEHOST_ORIGINS.web, path);
}

export function webAsset(path: string): string {
	return webUrl(path);
}

export function resolvePublicWebOrigin(env: EnvLike = process.env): string {
	return (
		trimOrigin(env.TAPEHOST_PUBLIC_URL) ||
		trimOrigin(env.BETTER_AUTH_URL) ||
		TAPEHOST_ORIGINS.web
	);
}

export function resolvePublicApiOrigin(env: EnvLike = process.env): string {
	return trimOrigin(env.TAPEHOST_API_URL) || TAPEHOST_ORIGINS.api;
}

export function resolveTapeLinkBase(env: EnvLike = process.env): string {
	return (
		trimOrigin(env.TAPEHOST_TAPE_LINK_BASE) ||
		trimOrigin(env.TAPEHOST_TAPE_LINK_BASE_URL) ||
		TAPEHOST_ORIGINS.browser
	);
}