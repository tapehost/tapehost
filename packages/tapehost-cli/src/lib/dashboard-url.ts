import { resolveWebUrl } from "./config";

export function projectDeploymentsUrl(projectId: string, webUrl?: string): string {
	const base = (webUrl || resolveWebUrl()).replace(/\/$/, "");
	return `${base}/project/${projectId}?tab=deployments`;
}