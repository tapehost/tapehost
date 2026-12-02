import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import {
	assertLinkedProjectInOrg,
	ORG_ARGS,
	resolveOrgSlugForProjectCommands,
	resolveTapehostContext,
} from "../lib/org-context";
import { requireProjectLink } from "../lib/require-project-link";
import { withSpinner } from "../lib/with-spinner";
import {
	deploymentStatusLabel,
	formatDeploymentWhen,
	networkProfileLabel,
	shortDeploymentId,
} from "../lib/cli-labels";
import { handleNotSignedIn } from "../lib/cli-auth";
import {
	handleProjectAccessError,
	handleUnauthorizedError,
} from "../lib/cli-request-error";
import { resolveDeploymentSiteUrl } from "../lib/deployment-links";
import type { TapehostClient } from "../lib/trpc";

const LIST_LIMIT = 20;

type DeploymentRow = Awaited<
	ReturnType<TapehostClient["deployment"]["allByProject"]["query"]>
>[number];

function deploymentsListTitle(count: number) {
	return `${count} Deployment${count === 1 ? "" : "s"}`;
}

function printDeploymentBlock(row: {
	title: string;
	status: string;
	when: string;
	id: string;
	network: string | null;
	site: string | null;
}) {
	p.log.message(`Title: ${row.title}`);
	p.log.message(`Status: ${row.status}`);
	p.log.message(`When: ${row.when}`);
	p.log.message(`Id: ${row.id}`);
	if (row.network) {
		p.log.message(`Network: ${row.network}`);
	}
	if (row.site) {
		p.log.message(`Site: ${row.site}`);
	}
}

async function siteUrlsForDone(
	client: TapehostClient,
	webUrl: string,
	rows: DeploymentRow[],
): Promise<Map<string, string>> {
	const done = rows.filter((d) => d.status === "done");
	const entries = await Promise.all(
		done.map(async (d) => {
			const site = await resolveDeploymentSiteUrl(
				client,
				d.deploymentId,
				webUrl,
			);
			return [d.deploymentId, site] as const;
		}),
	);
	const map = new Map<string, string>();
	for (const [id, site] of entries) {
		if (site) {
			map.set(id, site);
		}
	}
	return map;
}

export const deploymentsCommand = defineCommand({
	meta: {
		name: "deployments",
		description: "List deployments for the linked application",
	},
	args: {
		...ORG_ARGS,
	},
	async run({ args }) {
		let list: DeploymentRow[];
		try {
			const loaded = await withSpinner("Loading deployments…", async () => {
				const ctx = await resolveTapehostContext({
					orgSlug: resolveOrgSlugForProjectCommands(args),
				});
				const link = requireProjectLink();
				await assertLinkedProjectInOrg(
					ctx.client,
					link.projectId,
					ctx.orgSlug,
				);
				const rows = await ctx.client.deployment.allByProject.query({
					projectId: link.projectId,
				});
				const slice = rows.slice(0, LIST_LIMIT);
				const sites = await siteUrlsForDone(
					ctx.client,
					ctx.webUrl,
					slice,
				);
				return { rows, slice, sites };
			});
			list = loaded.rows;
			const { slice, sites } = loaded;

			if (list.length === 0) {
				p.intro("Deployments");
				p.log.message("No deployments yet.");
				p.outro("");
				return;
			}

			p.intro(deploymentsListTitle(list.length));

			for (let i = 0; i < slice.length; i++) {
				const d = slice[i]!;
				if (i > 0) {
					p.log.message("---");
				}
				const title =
					d.title?.trim() || shortDeploymentId(d.deploymentId);
				printDeploymentBlock({
					title,
					status: deploymentStatusLabel(d.status),
					when: formatDeploymentWhen(d.createdAt),
					id: d.deploymentId,
					network: d.networkProfile
						? networkProfileLabel(d.networkProfile)
						: null,
					site: sites.get(d.deploymentId) ?? null,
				});
			}

			if (list.length > LIST_LIMIT) {
				p.log.message(
					`Showing ${LIST_LIMIT} of ${list.length} deployments.`,
				);
			}

			p.outro("");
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
	},
});