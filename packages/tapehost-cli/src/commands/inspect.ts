import * as p from "@clack/prompts";
import { defineCommand } from "citty";
import {
	assertLinkedProjectInOrg,
	ORG_ARGS,
	resolveOrgSlugForProjectCommands,
	resolveTapehostContext,
} from "../lib/org-context";
import { requireProjectLink } from "../lib/require-project-link";
import { absoluteTapeHref } from "../lib/tape-access-url";
import { handleNotSignedIn } from "../lib/cli-auth";
import {
	handleProjectAccessError,
	handleUnauthorizedError,
} from "../lib/cli-request-error";
import { withSpinner } from "../lib/with-spinner";
import {
	deploymentStatusLabel,
	formatDeploymentWhen,
	networkProfileLabel,
	shortDeploymentId,
} from "../lib/cli-labels";

export const inspectCommand = defineCommand({
	meta: { name: "inspect", description: "Inspect a deployment" },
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
		const loaded = await (async () => {
			try {
				return await withSpinner("Loading deployment…", async () => {
					const { client: c, orgSlug, webUrl: w } =
						await resolveTapehostContext({
							orgSlug: resolveOrgSlugForProjectCommands(args),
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
				});
			} catch (error) {
				if (handleNotSignedIn(error)) {
					return { handled: true as const };
				}
				if (handleProjectAccessError(error)) {
					return { handled: true as const };
				}
				if (handleUnauthorizedError(error)) {
					return { handled: true as const };
				}
				throw error;
			}
		})();
		if ("handled" in loaded) {
			return;
		}
		const { row, client, webUrl } = loaded;
		if (!row) {
			p.cancel("Deployment not found for linked application.");
			process.exit(1);
		}
		const introTitle =
			row.title?.trim() || shortDeploymentId(row.deploymentId);
		p.intro(introTitle);
		p.log.info(`Status: ${deploymentStatusLabel(row.status)}`);
		if (row.createdAt) {
			p.log.info(`Created: ${formatDeploymentWhen(row.createdAt)}`);
		}
		if (row.networkProfile) {
			p.log.info(`Network: ${networkProfileLabel(row.networkProfile)}`);
		}
		if (row.status === "done") {
			const access = await withSpinner("Fetching tape URL…", () =>
				client.deployment.tapeAccess.query({
					deploymentId: row.deploymentId,
				}),
			);
			const tapeLink = absoluteTapeHref(access?.tapeUrl, webUrl);
			const viewerLink = absoluteTapeHref(access?.containerViewerUrl, webUrl);
			if (tapeLink) {
				p.log.success(tapeLink);
			} else if (viewerLink) {
				p.log.success(viewerLink);
			}
		}
		if (row.errorMessage) {
			p.log.warn(row.errorMessage);
		}
		p.outro(row.status === "done" ? "Live on Tape" : "");
	},
});