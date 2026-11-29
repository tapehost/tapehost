import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { loadProjectLink } from "../lib/config";
import { createTapehostClient } from "../lib/trpc";

export const deploymentsCommand = defineCommand({
	meta: { description: "List deployments for the linked application" },
	async run() {
		const link = loadProjectLink();
		if (!link) {
			p.cancel("No linked project.");
			process.exit(1);
		}
		const client = createTapehostClient();
		const list = await client.deployment.all.query({
			applicationId: link.applicationId,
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