/** Sync production host with config/tapehost-production-origins.json */
const TAPEHOST_BROWSER_ORIGIN = "https://browser.tapehost.com";

const LOCAL_BROWSER_ORIGIN = "http://127.0.0.1:5180";

function trimOrigin(url: string): string {
	return url.trim().replace(/\/+$/, "");
}

/** Canonical Tape browser home on the dedicated browser origin. */
export function tapeBrowserHomeUrl(): string {
	const base = import.meta.env.VITE_TAPE_LINK_BASE?.trim();
	if (base) {
		return `${trimOrigin(base)}/testnet`;
	}
	if (import.meta.env.DEV) {
		return `${LOCAL_BROWSER_ORIGIN}/testnet`;
	}
	return `${TAPEHOST_BROWSER_ORIGIN}/testnet`;
}