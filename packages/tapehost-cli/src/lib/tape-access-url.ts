import { loadGlobalCredentials, resolveWebUrl } from "./config";

function resolveTapeLinkBase(): string {
	const base =
		process.env.TAPEHOST_TAPE_LINK_BASE?.trim() ||
		process.env.TAPEHOST_TAPE_LINK_BASE_URL?.trim() ||
		process.env.TAPEHOST_WEB_URL?.trim() ||
		loadGlobalCredentials()?.webUrl ||
		resolveWebUrl();
	return base.replace(/\/$/, "");
}

/** Turn `/testnet/foo.tape` into a full URL for terminal + browser open. */
export function absoluteTapeHref(
	href: string | null | undefined,
	webUrl?: string,
): string | null {
	if (!href?.trim()) {
		return null;
	}
	const path = href.trim();
	if (/^https?:\/\//i.test(path)) {
		return path;
	}
	const base = webUrl?.replace(/\/$/, "") || resolveTapeLinkBase();
	if (path.startsWith("/")) {
		return `${base}${path}`;
	}
	return `${base}/${path}`;
}