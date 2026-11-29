import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import { loadProjectLink, saveProjectLink, type ProjectLink } from "../lib/config";
import { createTapehostClient } from "../lib/trpc";

export const linkCommand = defineCommand({
	meta: { description: "Link directory to a Tapehost application" },
	async run() {
		const client = createTapehostClient();
		const existing = loadProjectLink();
		p.intro("Link project");

		const applicationId = await p.text({
			message: "Application ID",
			placeholder: existing?.applicationId,
			initialValue: existing?.applicationId,
			validate: (v) => (v?.trim() ? undefined : "Required"),
		});
		if (p.isCancel(applicationId)) {
			p.cancel("Cancelled");
			process.exit(0);
		}

		const app = await client.application.one.query({
			applicationId: String(applicationId).trim(),
		});

		const link: ProjectLink = {
			applicationId: app.applicationId,
			projectId: app.environment.projectId,
			environmentId: app.environmentId,
			defaultNetwork: existing?.defaultNetwork ?? "operator-testnet-1952",
		};
		saveProjectLink(link);
		p.outro(`Linked ${app.appName} (${app.applicationId})`);
	},
});