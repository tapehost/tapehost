import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import {
	loadProjectLink,
	saveProjectLink,
	type ProjectLink,
} from "../lib/config";
import { listLinkableProjects } from "../lib/list-linkable-apps";
import {
	ORG_ARGS,
	resolveOrgSlugForProjectCommands,
	resolveTapehostContext,
} from "../lib/org-context";
import { handleNotSignedIn } from "../lib/cli-auth";
import {
	handleProjectAccessError,
	handleUnauthorizedError,
} from "../lib/cli-request-error";
import type { TapehostClient } from "../lib/trpc";
import { withSpinner } from "../lib/with-spinner";
import { CLI_DEPLOY_NETWORK_TESTNET } from "../lib/deploy-network";
function linkOutro(name: string) {
	p.outro(`Linked ${name}`);
}

const MANUAL_ID = "__manual_project_id__";

async function linkProject(
	client: TapehostClient,
	projectId: string,
	existing: ProjectLink | null,
	orgSlug: string,
) {
	const trimmed = projectId.trim();
	const project = await withSpinner("Linking project…", () =>
		client.project.one.query({ projectId: trimmed }),
	);

	const link: ProjectLink = {
		projectId: trimmed,
		defaultNetwork: existing?.defaultNetwork ?? CLI_DEPLOY_NETWORK_TESTNET,
		orgSlug,
	};
	saveProjectLink(link);
	linkOutro(project.name);
}

export const linkCommand = defineCommand({
	meta: { name: "link", description: "Link directory to a Tapehost project" },
	args: {
		...ORG_ARGS,
		projectId: {
			type: "positional",
			description: "Project ID (skips interactive picker)",
			required: false,
		},
	},
	async run({ args }) {
		const existing = loadProjectLink();
		p.intro("Link project");

		const positionalId =
			typeof args.projectId === "string" ? args.projectId.trim() : "";

		let client: TapehostClient;
		let orgSlug: string;
		try {
			if (positionalId) {
				({ client, orgSlug } = await withSpinner("Connecting…", () =>
					resolveTapehostContext({
						orgSlug: resolveOrgSlugForProjectCommands(args),
					}),
				));
				await linkProject(client, positionalId, existing, orgSlug);
				return;
			}
		} catch (error) {
			if (handleNotSignedIn(error)) {
				return;
			}
			if (handleProjectAccessError(error)) {
				return;
			}
			if (handleUnauthorizedError(error)) {
				return;
			}
			throw error;
		}

		let projects: Awaited<ReturnType<typeof listLinkableProjects>>;
		try {
			({ client, projects, orgSlug } = await withSpinner(
				"Loading projects…",
				async () => {
					const ctx = await resolveTapehostContext({
						orgSlug: resolveOrgSlugForProjectCommands(args),
					});
					const rows = await listLinkableProjects(ctx.client);
					return {
						client: ctx.client,
						projects: rows,
						orgSlug: ctx.orgSlug,
					};
				},
			));
		} catch (error) {
			if (handleNotSignedIn(error)) {
				return;
			}
			if (handleProjectAccessError(error)) {
				return;
			}
			if (handleUnauthorizedError(error)) {
				return;
			}
			throw error;
		}
		if (projects.length === 0) {
			p.log.warn("No projects in this organization.");
			p.log.info(
				"Create one with `tapehost init` or in the dashboard, then run `tapehost link` again.",
			);
			p.cancel("Nothing to link");
			process.exit(1);
		}

		const picked = await p.select({
			message: "Project to link",
			options: [
				...projects.map((row) => ({
					value: row.projectId,
					label: row.projectName,
					hint: row.sourceLabel,
				})),
				{
					value: MANUAL_ID,
					label: "Enter project ID manually",
				},
			],
		});
		if (p.isCancel(picked)) {
			p.cancel("Cancelled");
			process.exit(0);
		}

		if (picked === MANUAL_ID) {
			const projectId = await p.text({
				message: "Project ID",
				placeholder: existing?.projectId,
				initialValue: existing?.projectId,
				validate: (v) => (v?.trim() ? undefined : "Required"),
			});
			if (p.isCancel(projectId)) {
				p.cancel("Cancelled");
				process.exit(0);
			}
			await linkProject(client, String(projectId), existing, orgSlug);
			return;
		}

		const match = projects.find((row) => row.projectId === picked);
		if (match) {
			const link: ProjectLink = {
				projectId: match.projectId,
				defaultNetwork: existing?.defaultNetwork ?? CLI_DEPLOY_NETWORK_TESTNET,
				orgSlug,
			};
			saveProjectLink(link);
			linkOutro(match.projectName);
			return;
		}

		await linkProject(client, String(picked), existing, orgSlug);
	},
});