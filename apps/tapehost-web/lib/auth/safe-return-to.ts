const DEFAULT_RETURN = "/home";

/** Same-origin relative path only — blocks open redirects. */
export function safeReturnToPath(
	value: string | string[] | undefined,
	fallback = DEFAULT_RETURN,
): string {
	const raw = Array.isArray(value) ? value[0] : value;
	if (!raw?.trim()) {
		return fallback;
	}
	const path = raw.trim();
	if (!path.startsWith("/") || path.startsWith("//")) {
		return fallback;
	}
	if (path.includes("://")) {
		return fallback;
	}
	return path;
}