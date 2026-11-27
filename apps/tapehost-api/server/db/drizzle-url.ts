/**
 * Connection URL for drizzle-kit (push / generate / studio).
 *
 * Use a direct Postgres endpoint when the app uses a pooler (e.g. Neon `-pooler`).
 * Introspection on `push` is many round-trips; poolers add latency and can block DDL.
 */
function isLocalPostgresHost(hostname: string): boolean {
	const h = hostname.toLowerCase();
	return h === "localhost" || h === "127.0.0.1" || h === "::1";
}

/** Supabase transaction pooler → direct session host for drizzle-kit DDL. */
function supabasePoolerToDirect(parsed: URL): void {
	if (!parsed.hostname.includes(".pooler.supabase.com")) {
		return;
	}
	const user = decodeURIComponent(parsed.username);
	const ref = user.includes(".") ? user.split(".").slice(1).join(".") : "";
	if (!ref) {
		return;
	}
	parsed.hostname = `db.${ref}.supabase.co`;
	parsed.port = "5432";
	parsed.searchParams.delete("pgbouncer");
}

export function resolveDrizzleDatabaseUrl(appUrl: string): string {
	const override = process.env.DRIZZLE_DATABASE_URL?.trim();
	if (override) {
		return override;
	}
	try {
		const parsed = new URL(appUrl);
		if (parsed.hostname.includes("-pooler.")) {
			parsed.hostname = parsed.hostname.replace("-pooler.", ".");
		}
		supabasePoolerToDirect(parsed);
		// channel_binding=require breaks some Node pg + Neon combos during kit introspection.
		parsed.searchParams.delete("channel_binding");
		const local = isLocalPostgresHost(parsed.hostname);
		if (!local && !parsed.searchParams.has("sslmode")) {
			parsed.searchParams.set("sslmode", "require");
		}
		if (local) {
			parsed.searchParams.delete("sslmode");
		}
		return parsed.toString();
	} catch {
		return appUrl.replace(/-pooler\./, ".").replace(/[?&]channel_binding=[^&]*/g, "");
	}
}