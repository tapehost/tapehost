import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { requireProjectLink } from "../lib/require-project-link";
import { absoluteTapeHref } from "../lib/tape-access-url";
import { createTapehostClient } from "../lib/trpc";

export const inspectCommand = defineCommand({
	meta: { description: "Inspect a deployment" },
	args: {
		deploymentId: {
			type: "positional",
			description: "Deployment ID",
			required: true,
		},
	},
	async run({ args }) {
		const link = requireProjectLink();
		const deploymentId = String(args.deploymentId);
		const client = createTapehostClient();
		const list = await client.deployment.allByProject.query({
			projectId: link.projectId,
		});
		const row = list.find(
			(d) =>
				d.deploymentId === deploymentId ||
				d.deploymentId.startsWith(deploymentId),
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
			const access = await client.deployment.tapeAccess.query({
				deploymentId: row.deploymentId,
			});
			const tapeLink = absoluteTapeHref(access?.tapeUrl);
			const viewerLink = absoluteTapeHref(access?.containerViewerUrl);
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