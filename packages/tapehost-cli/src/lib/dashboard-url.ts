import { resolveWebUrl } from "./config";

export function projectDeploymentsUrl(projectId: string): string {
	const base = resolveWebUrl();
	return `${base}/project/${projectId}?tab=deployments`;
}