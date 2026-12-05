import { TAPEHOST_ORIGINS } from "./origins";
import { trimOrigin } from "./helpers";

export type EnvLike = Record<string, string | undefined>;

/** Public web/dashboard origin (`TAPEHOST_PUBLIC_URL` → `BETTER_AUTH_URL` → default). */
export function resolvePublicWebOrigin(env: EnvLike = process.env): string {
	return (
		trimOrigin(env.TAPEHOST_PUBLIC_URL) ||
		trimOrigin(env.BETTER_AUTH_URL) ||
		TAPEHOST_ORIGINS.web
	);
}

/** Public API origin (`TAPEHOST_API_URL` → default). */
export function resolvePublicApiOrigin(env: EnvLike = process.env): string {
	return trimOrigin(env.TAPEHOST_API_URL) || TAPEHOST_ORIGINS.api;
}

/** Tape browser base for viewer links. */
export function resolveTapeLinkBase(env: EnvLike = process.env): string {
	return (
		trimOrigin(env.TAPEHOST_TAPE_LINK_BASE) ||
		trimOrigin(env.TAPEHOST_TAPE_LINK_BASE_URL) ||
		TAPEHOST_ORIGINS.browser
	);
}