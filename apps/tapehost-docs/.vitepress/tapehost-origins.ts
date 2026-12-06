/** Sync production host with config/tapehost-production-origins.json */
const TAPEHOST_WEB_PROD = "https://tapehost.com";

function trimOrigin(url: string): string {
	return url.trim().replace(/\/+$/, "");
}

export const TAPEHOST_WEB_ORIGIN = (() => {
	const explicit = import.meta.env.VITE_TAPEHOST_WEB_URL?.trim();
	if (explicit) {
		return trimOrigin(explicit);
	}
	if (import.meta.env.DEV) {
		return "http://localhost:5173";
	}
	return TAPEHOST_WEB_PROD;
})();