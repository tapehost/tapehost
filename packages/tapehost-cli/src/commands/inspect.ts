import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { loadProjectLink } from "../lib/config";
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
		const link = loadProjectLink();
		if (!link) {
			p.cancel("No linked project.");
			process.exit(1);
		}
		const deploymentId = String(args.deploymentId);
		const client = createTapehostClient();
		const list = await client.deployment.all.query({
			applicationId: link.applicationId,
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
			if (access.tapeUrl) p.log.success(`Tape URL: ${access.tapeUrl}`);
			if (access.containerViewerUrl) {
				p.log.info(`Viewer: ${access.containerViewerUrl}`);
			}
		}
		if (row.errorMessage) {
			p.log.warn(row.errorMessage);
		}
		p.outro("");
	},
});