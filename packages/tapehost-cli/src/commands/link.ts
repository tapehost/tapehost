import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import {
	loadProjectLink,
	saveProjectLink,
	type ProjectLink,
} from "../lib/config";
import { listLinkableApplications } from "../lib/list-linkable-apps";
import { createTapehostClient } from "../lib/trpc";

const MANUAL_ID = "__manual_application_id__";

async function linkApplication(
	applicationId: string,
	existing: ProjectLink | null,
) {
	const client = createTapehostClient();
	const app = await client.application.one.query({
		applicationId: applicationId.trim(),
	});

	const link: ProjectLink = {
		applicationId: app.applicationId,
		projectId: app.environment.projectId,
		environmentId: app.environmentId,
		defaultNetwork: existing?.defaultNetwork ?? "operator-testnet-1952",
	};
	saveProjectLink(link);
	p.outro(`Linked ${app.appName} (${app.applicationId})`);
}

export const linkCommand = defineCommand({
	meta: { description: "Link directory to a Tapehost application" },
	args: {
		applicationId: {
			type: "positional",
			description: "Application ID (skips interactive picker)",
			required: false,
		},
	},
	async run({ args }) {
		const client = createTapehostClient();
		const existing = loadProjectLink();
		p.intro("Link project");

		const positionalId =
			typeof args.applicationId === "string" ? args.applicationId.trim() : "";
		if (positionalId) {
			await linkApplication(positionalId, existing);
			return;
		}

		const apps = await listLinkableApplications(client);
		if (apps.length === 0) {
			p.log.warn("No applications in your organization.");
			p.log.info(
				"Create one with `tapehost init` or in the dashboard, then run `tapehost link` again.",
			);
			p.cancel("Nothing to link");
			process.exit(1);
		}

		const picked = await p.select({
			message: "Application to link",
			options: [
				...apps.map((app) => ({
					value: app.applicationId,
					label: `${app.projectName} / ${app.appName}`,
					hint: app.sourceLabel,
				})),
				{
					value: MANUAL_ID,
					label: "Enter application ID manually",
				},
			],
		});
		if (p.isCancel(picked)) {
			p.cancel("Cancelled");
			process.exit(0);
		}

		if (picked === MANUAL_ID) {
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
			await linkApplication(String(applicationId), existing);
			return;
		}

		const match = apps.find((a) => a.applicationId === picked);
		if (match) {
			const link: ProjectLink = {
				applicationId: match.applicationId,
				projectId: match.projectId,
				environmentId: match.environmentId,
				defaultNetwork: existing?.defaultNetwork ?? "operator-testnet-1952",
			};
			saveProjectLink(link);
			p.outro(`Linked ${match.appName} (${match.applicationId})`);
			return;
		}

		await linkApplication(String(picked), existing);
	},
});