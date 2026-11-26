import type { Options } from "postgres";

function isLocalPostgresHost(hostname: string): boolean {
	const h = hostname.toLowerCase();
	return h === "localhost" || h === "127.0.0.1" || h === "::1";
}

/** `postgres` client SSL for DATABASE_URL / DRIZZLE_DATABASE_URL. */
export function postgresSslForUrl(url: string): Options["ssl"] {
	try {
		const parsed = new URL(url);
		if (isLocalPostgresHost(parsed.hostname)) {
			return false;
		}
		const mode = parsed.searchParams.get("sslmode")?.toLowerCase();
		if (mode === "disable") {
			return false;
		}
		if (mode === "prefer") {
			return "prefer";
		}
		return "require";
	} catch {
		return "require";
	}
}

export function postgresOptionsForUrl(
	url: string,
	extra: Options = {},
): Options {
	return { ...extra, ssl: postgresSslForUrl(url) };
}