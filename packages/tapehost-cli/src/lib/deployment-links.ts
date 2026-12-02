import * as p from "@clack/prompts";
import { projectDeploymentsUrl } from "./dashboard-url";
import { absoluteTapeHref } from "./tape-access-url";
import type { TapehostClient } from "./trpc";

export async function resolveDeploymentSiteUrl(
	client: TapehostClient,
	deploymentId: string,
	webUrl: string,
): Promise<string | null> {
	try {
		const access = await client.deployment.tapeAccess.query({ deploymentId });
		if (!access) {
			return null;
		}
		const tapeLink = absoluteTapeHref(access.tapeUrl, webUrl);
		if (tapeLink) {
			return tapeLink;
		}
		return absoluteTapeHref(access.containerViewerUrl, webUrl);
	} catch {
		return null;
	}
}

export function printDeploymentDashboard(
	projectId: string,
	webUrl: string,
): void {
	p.log.success(`Dashboard: ${projectDeploymentsUrl(projectId, webUrl)}`);
}

/** Best-effort tape / viewer URLs (may be empty while the deployment is still building). */
export async function printDeploymentTapeLinks(
	client: TapehostClient,
	deploymentId: string,
	webUrl: string,
): Promise<boolean> {
	const site = await resolveDeploymentSiteUrl(client, deploymentId, webUrl);
	if (!site) {
		return false;
	}
	p.log.success(site);
	return true;
}