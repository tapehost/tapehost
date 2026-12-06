import { tapeBrowserHomeUrl } from "@/lib/tape-browser-url";

/** Sync host strings with config/tapehost-production-origins.json */

const TAPEHOST_WEB_ORIGIN = "https://tapehost.com";
const TAPEHOST_DOCS_ORIGIN = "https://docs.tapehost.com";
export const TAPEHOST_API_ORIGIN = "https://api.tapehost.com";

const LOCAL_DOCS_ORIGIN = "http://localhost:5174";

function trimOrigin(url: string): string {
	return url.trim().replace(/\/+$/, "");
}

function resolveTapehostWebOrigin(): string {
	if (import.meta.env.DEV) {
		const dev = import.meta.env.VITE_TAPEHOST_PUBLIC_URL?.trim();
		if (dev) {
			return trimOrigin(dev);
		}
		return "http://localhost:5173";
	}
	return TAPEHOST_WEB_ORIGIN;
}

function resolveTapehostDocsUrl(): string {
	const explicit = import.meta.env.VITE_TAPEHOST_DOCS_URL?.trim();
	if (explicit) {
		return trimOrigin(explicit);
	}
	if (import.meta.env.DEV) {
		return LOCAL_DOCS_ORIGIN;
	}
	return TAPEHOST_DOCS_ORIGIN;
}

/** Public Tapehost docs (VitePress). */
export const tapehostDocsUrl = resolveTapehostDocsUrl();

/** Default viewer home (X Layer testnet). */
export const tapehostBrowserHomeUrl = tapeBrowserHomeUrl();

/** DeWEB tape viewer origin (no path). */
export const tapehostBrowserUrl = tapehostBrowserHomeUrl.replace(/\/testnet$/, "");

export const cliInstallCurl = `curl -fsSL ${resolveTapehostWebOrigin()}/cli/install.sh | bash`;

export const tapehostSocialLinks = {
	github: "https://github.com/tapehost/tapehost",
	telegram: "https://t.me/Tapehosthq",
	twitter: "https://x.com/Tapehosthq",
} as const;