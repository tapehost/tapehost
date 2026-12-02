import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import {
	assertLinkedProjectInOrg,
	ORG_ARGS,
	resolveOrgSlugFromArgs,
	resolveTapehostContext,
} from "../lib/org-context";
import { requireProjectLink } from "../lib/require-project-link";
import { absoluteTapeHref } from "../lib/tape-access-url";
import { withSpinner } from "../lib/with-spinner";

export const inspectCommand = defineCommand({
	meta: { description: "Inspect a deployment" },
	args: {
		...ORG_ARGS,
		deploymentId: {
			type: "positional",
			description: "Deployment ID",
			required: true,
		},
	},
	async run({ args }) {
		const deploymentId = String(args.deploymentId);
		const { row, client, webUrl } = await withSpinner(
			"Loading deployment…",
			async () => {
				const { client: c, orgSlug, webUrl: w } = await resolveTapehostContext({
					orgSlug: resolveOrgSlugFromArgs(args),
				});
				const link = requireProjectLink();
				await assertLinkedProjectInOrg(c, link.projectId, orgSlug);
				const list = await c.deployment.allByProject.query({
					projectId: link.projectId,
				});
				const found = list.find(
					(d) =>
						d.deploymentId === deploymentId ||
						d.deploymentId.startsWith(deploymentId),
				);
				if (!found) {
					return { row: null, client: c, webUrl: w };
				}
				return { row: found, client: c, webUrl: w };
			},
		);
		if (!row) {
			p.cancel("Deployment not found for linked application.");
			process.exit(1);
		}
		p.intro(row.deploymentId);
		p.log.info(`Status: ${row.status}`);
		if (row.title) p.log.info(`Title: ${row.title}`);
		if (row.createdAt) p.log.info(`Created: ${row.createdAt}`);
		if (row.networkProfile) p.log.info(`Network: ${row.networkProfile}`);
		if (row.status === "done") {
			const access = await withSpinner("Fetching tape URL…", () =>
				client.deployment.tapeAccess.query({
					deploymentId: row.deploymentId,
				}),
			);
			const tapeLink = absoluteTapeHref(access?.tapeUrl, webUrl);
			const viewerLink = absoluteTapeHref(access?.containerViewerUrl, webUrl);
			if (tapeLink) p.log.success(`Tape URL: ${tapeLink}`);
			if (viewerLink) {
				p.log.info(`Viewer: ${viewerLink}`);
			}
		}
		if (row.errorMessage) {
			p.log.warn(row.errorMessage);
		}
		p.outro("");
	},
});