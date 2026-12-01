import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import {
	assertLinkedProjectInOrg,
	ORG_ARGS,
	resolveOrgSlugFromArgs,
	resolveTapehostContext,
} from "../lib/org-context";
import { requireProjectLink } from "../lib/require-project-link";

export const deploymentsCommand = defineCommand({
	meta: { description: "List deployments for the linked application" },
	args: {
		...ORG_ARGS,
	},
	async run({ args }) {
		const { client, orgSlug } = await resolveTapehostContext({
			orgSlug: resolveOrgSlugFromArgs(args),
		});
		const link = requireProjectLink();
		await assertLinkedProjectInOrg(client, link.projectId, orgSlug);
		const list = await client.deployment.allByProject.query({
			projectId: link.projectId,
		});
		if (list.length === 0) {
			p.outro("No deployments yet.");
			return;
		}
		p.intro("Deployments");
		const rows = list.slice(0, 20).map((d) => ({
			id: d.deploymentId.slice(0, 8),
			status: d.status,
			title: (d.title || "").slice(0, 40),
			created: d.createdAt?.slice(0, 19) ?? "",
		}));
		console.table(rows);
		p.outro("");
	},
});