import { TAPEHOST_ORIGINS } from "./origins";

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

/** Absolute URL on the web dashboard origin. */
export function webUrl(path: string): string {
	return joinPath(TAPEHOST_ORIGINS.web, path);
}

/** Static asset on the web origin (e.g. `/logo.png`). */
export function webAsset(path: string): string {
	return webUrl(path);
}

export const cliInstallCurl = `curl -fsSL ${TAPEHOST_ORIGINS.web}/cli/install.sh | bash`;