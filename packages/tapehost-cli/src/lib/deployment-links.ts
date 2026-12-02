import * as p from "@clack/prompts";
import { projectDeploymentsUrl } from "./dashboard-url";
import { absoluteTapeHref } from "./tape-access-url";
import type { TapehostClient } from "./trpc";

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
	try {
		const access = await client.deployment.tapeAccess.query({ deploymentId });
		if (!access) {
			return false;
		}
		const tapeLink = absoluteTapeHref(access.tapeUrl, webUrl);
		const viewerLink = absoluteTapeHref(access.containerViewerUrl, webUrl);
		if (tapeLink) {
			p.log.success(tapeLink);
			return true;
		}
		if (viewerLink) {
			p.log.message(`Viewer: ${viewerLink}`);
			return true;
		}
	} catch {
		// publish metadata may not exist yet
	}
	return false;
}