import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { loadCliSession, resolveApiUrl, resolveApiUrlFromEnvOrFile } from "../../lib/config";
import { createTapehostClient, hasAuthCredentials } from "../../lib/trpc";
import { withSpinner } from "../../lib/with-spinner";

function orgSlug(org: { id: string; slug: string | null | undefined }) {
	return org.slug?.trim() || org.id;
}

export const orgsListCommand = defineCommand({
	meta: { description: "List organizations you belong to" },
	args: {
		json: {
			type: "boolean",
			description: "Output JSON",
			default: false,
		},
	},
	async run({ args }) {
		if (!hasAuthCredentials()) {
			if (args.json) {
				console.log(JSON.stringify({ organizations: [], error: "not_signed_in" }));
				process.exit(1);
			}
			p.intro("orgs list");
			p.log.message("Not signed in.");
			p.log.info(
				`Run \`tapehost login\` or set TAPEHOST_API_KEY. API: ${resolveApiUrl()}`,
			);
			p.outro("");
			process.exit(1);
		}

		const session = loadCliSession();
		const apiUrl = resolveApiUrlFromEnvOrFile(session);
		const apiKey =
			process.env.TAPEHOST_API_KEY?.trim() || session?.apiKey;
		if (!apiKey?.trim()) {
			if (args.json) {
				console.log(JSON.stringify({ organizations: [], error: "missing_api_key" }));
				process.exit(1);
			}
			p.cancel("Missing TAPEHOST_API_KEY");
			process.exit(1);
		}

		const client = createTapehostClient({ apiUrl, apiKey });

		try {
			if (!args.json) {
				p.intro("Organizations");
			}
			const [organizations, active] = await withSpinner(
				"Loading organizations…",
				() =>
					Promise.all([
						client.organization.all.query(),
						client.organization.active.query(),
					]),
				{ enabled: !args.json },
			);

			const rows = organizations
				.map((org) => {
					const membership = org.members?.[0];
					const slug = orgSlug(org);
					return {
						id: org.id,
						slug,
						name: org.name?.trim() || slug,
						role: membership?.role ?? "member",
						isDefault: Boolean(membership?.isDefault),
					};
				})
				.sort((a, b) => {
					if (a.isDefault !== b.isDefault) {
						return a.isDefault ? -1 : 1;
					}
					return a.name.localeCompare(b.name);
				});

			const activeSlug = active ? orgSlug(active) : null;

			if (args.json) {
				console.log(
					JSON.stringify(
						{
							organizations: rows,
							deployDefaultSlug: activeSlug,
						},
						null,
						2,
					),
				);
				return;
			}

			if (rows.length === 0) {
				p.log.message("No organizations. Create or join one in the dashboard.");
				p.outro("");
				return;
			}

			const tableRows = rows.map((row) => ({
				slug: row.slug,
				name: row.name.slice(0, 32),
				role: row.role,
				default: row.isDefault ? "★" : "",
			}));
			console.table(tableRows);

			if (activeSlug) {
				p.log.info(
					`Default for deploy (no --org): ${activeSlug}`,
				);
			}
			p.log.info("Override: tapehost deploy --org <slug>");
			p.outro("");
		} catch (error) {
			if (args.json) {
				console.log(
					JSON.stringify({
						organizations: [],
						error:
							error instanceof Error ? error.message : "request_failed",
					}),
				);
				process.exit(1);
			}
			p.cancel(
				error instanceof Error
					? error.message
					: "Failed to list organizations",
			);
			process.exit(1);
		}
	},
});