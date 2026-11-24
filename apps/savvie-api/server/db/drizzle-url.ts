/**
 * Connection URL for drizzle-kit (push / generate / studio).
 *
 * Use a direct Postgres endpoint when the app uses a pooler (e.g. Neon `-pooler`).
 * Introspection on `push` is many round-trips; poolers add latency and can block DDL.
 */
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
		// channel_binding=require breaks some Node pg + Neon combos during kit introspection.
		parsed.searchParams.delete("channel_binding");
		if (!parsed.searchParams.has("sslmode")) {
			parsed.searchParams.set("sslmode", "require");
		}
		return parsed.toString();
	} catch {
		return appUrl.replace(/-pooler\./, ".").replace(/[?&]channel_binding=[^&]*/g, "");
	}
}