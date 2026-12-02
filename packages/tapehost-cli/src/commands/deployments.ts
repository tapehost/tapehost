import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import {
	assertLinkedProjectInOrg,
	ORG_ARGS,
	resolveOrgSlugFromArgs,
	resolveTapehostContext,
} from "../lib/org-context";
import { requireProjectLink } from "../lib/require-project-link";
import { withSpinner } from "../lib/with-spinner";
import {
	deploymentStatusLabel,
	formatDeploymentWhen,
} from "../lib/cli-labels";
import { handleNotSignedIn } from "../lib/cli-auth";
import { printTable } from "../lib/print-table";
import type { TapehostClient } from "../lib/trpc";

export const deploymentsCommand = defineCommand({
	meta: { description: "List deployments for the linked application" },
	args: {
		...ORG_ARGS,
	},
	async run({ args }) {
		p.intro("Deployments");
		let list: Awaited<
			ReturnType<TapehostClient["deployment"]["allByProject"]["query"]>
		>;
		try {
			list = await withSpinner("Loading deployments…", async () => {
				const { client, orgSlug } = await resolveTapehostContext({
					orgSlug: resolveOrgSlugFromArgs(args),
				});
				const link = requireProjectLink();
				await assertLinkedProjectInOrg(client, link.projectId, orgSlug);
				return client.deployment.allByProject.query({
					projectId: link.projectId,
				});
			});
		} catch (error) {
			if (handleNotSignedIn(error)) {
				return;
			}
			throw error;
		}
		if (list.length === 0) {
			p.outro("No deployments yet.");
			return;
		}
		const columns = [
			{ key: "when" as const, label: "When" },
			{ key: "status" as const, label: "Status" },
			{ key: "title" as const, label: "Title" },
		];
		const tableRows = list.slice(0, 20).map((d) => ({
			when: formatDeploymentWhen(d.createdAt),
			status: deploymentStatusLabel(d.status),
			title: (d.title || "").slice(0, 40),
		}));
		printTable(columns, tableRows);
		p.outro("");
	},
});