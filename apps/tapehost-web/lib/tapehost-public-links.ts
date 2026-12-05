/** Sync host strings with config/tapehost-production-origins.json */

const TAPEHOST_WEB_ORIGIN = "https://tapehost.com";
export const TAPEHOST_DOCS_ORIGIN = "https://docs.tapehost.com";
export const TAPEHOST_API_ORIGIN = "https://api.tapehost.com";

/** Public Tapehost docs (VitePress). */
export const tapehostDocsUrl = TAPEHOST_DOCS_ORIGIN;

export const cliInstallCurl = `curl -fsSL ${TAPEHOST_WEB_ORIGIN}/cli/install.sh | bash`;

export const tapehostSocialLinks = {
	github: "https://github.com/tapehost/tapehost",
	telegram: "https://t.me/Tapehosthq",
	twitter: "https://x.com/Tapehosthq",
} as const;