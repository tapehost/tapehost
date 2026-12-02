/**
 * Studio API prefix when embedded in Tapehost (tapehost-api mounts at /api/studio).
 */
const studioApiPrefix = (): string => {
	const fromEnv = process.env.NEXT_PUBLIC_TAPEHOST_STUDIO_API_PREFIX?.replace(
		/\/$/,
		"",
	);
	if (fromEnv) return fromEnv;
	return "/api/studio";
};

export const studioApiPath = (path: string): string => {
	const normalized = path.startsWith("/") ? path : `/${path}`;
	return `${studioApiPrefix()}${normalized}`;
};

/** Browser calls include session cookies for tapehost-api studio auth. */
export const studioFetch = (
	path: string,
	init?: RequestInit,
): Promise<Response> =>
	fetch(studioApiPath(path), { credentials: "include", ...init });

/** Server-side calls hit tapehost-api `/api/studio` (or legacy dev sidecar). */
export const serverStudioApiUrl = (path: string): string => {
	const normalized = path.startsWith("/") ? path : `/${path}`;
	const sidecar = process.env.TAPEHOST_STUDIO_SIDECAR_URL?.replace(/\/$/, "");
	if (sidecar) {
		return `${sidecar}/api${normalized}`;
	}
	const apiBase =
		process.env.TAPEHOST_API_URL?.replace(/\/$/, "") ??
		`http://127.0.0.1:${process.env.TAPEHOST_API_PORT ?? process.env.PORT ?? "4000"}`;
	return `${apiBase}/api/studio${normalized}`;
};