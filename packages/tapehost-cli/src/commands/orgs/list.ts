import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { loadCliSession, resolveApiUrlFromEnvOrFile } from "../../lib/config";
import {
	handleNotSignedIn,
	isNotSignedInError,
	reportNotSignedIn,
} from "../../lib/cli-auth";
import { createTapehostClient, hasAuthCredentials } from "../../lib/trpc";
import { withSpinner } from "../../lib/with-spinner";

function orgSlug(org: { id: string; slug: string | null | undefined }) {
	return org.slug?.trim() || org.id;
}

function orgListTitle(count: number) {
	return `${count} Organization${count === 1 ? "" : "s"}`;
}

function printOrgBlock(row: {
	id: string;
	slug: string;
	name: string;
	role: string;
	isDefault: boolean;
}) {
	p.log.message(`Name: ${row.name}`);
	p.log.message(`Slug: ${row.slug}`);
	p.log.message(`Role: ${row.role}`);
	if (row.isDefault) {
		p.log.message("Default: yes");
	}
}

export const orgsListCommand = defineCommand({
	meta: {
		name: "list",
		description: "List organizations you belong to",
	},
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
			p.intro("Organizations");
			reportNotSignedIn();
			return;
		}

		const session = loadCliSession();
		const apiUrl = resolveApiUrlFromEnvOrFile(session);
		const apiKey =
			process.env.TAPEHOST_API_KEY?.trim() || session?.apiKey;
		if (!apiKey?.trim()) {
			if (args.json) {
				console.log(JSON.stringify({ organizations: [], error: "not_signed_in" }));
				process.exit(1);
			}
			p.intro("Organizations");
			reportNotSignedIn();
			return;
		}

		const client = createTapehostClient({ apiUrl, apiKey });

		try {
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

			p.intro(orgListTitle(rows.length));

			if (rows.length === 0) {
				p.log.message("No organizations. Create or join one in the dashboard.");
				p.outro("");
				return;
			}

			for (let i = 0; i < rows.length; i++) {
				if (i > 0) {
					p.log.message("---");
				}
				printOrgBlock(rows[i]!);
			}

			const defaultOrg = rows.find((row) => row.isDefault);
			if (defaultOrg) {
				p.outro(
					`Default for deploy: ${defaultOrg.name} (${defaultOrg.slug})`,
				);
			} else {
				p.outro("");
			}
		} catch (error) {
			if (isNotSignedInError(error)) {
				if (args.json) {
					console.log(
						JSON.stringify({ organizations: [], error: "not_signed_in" }),
					);
					process.exit(1);
				}
				reportNotSignedIn();
				return;
			}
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