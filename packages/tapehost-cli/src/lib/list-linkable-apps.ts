import type { TapehostClient } from "./trpc";

export type LinkableApplication = {
	applicationId: string;
	projectId: string;
	projectName: string;
	environmentId: string;
	appName: string;
	sourceLabel: string;
};

export async function listLinkableApplications(
	client: TapehostClient,
): Promise<LinkableApplication[]> {
	const projects = await client.project.all.query();
	const out: LinkableApplication[] = [];
	for (const project of projects) {
		for (const env of project.environments ?? []) {
			for (const app of env.applications ?? []) {
				let sourceLabel = app.sourceType;
				if (app.sourceType === "cli") {
					sourceLabel = "CLI";
				} else if (
					app.sourceType === "github" &&
					app.owner &&
					app.repository
				) {
					sourceLabel = `${app.owner}/${app.repository}`;
				}
				out.push({
					applicationId: app.applicationId,
					projectId: project.projectId,
					projectName: project.name,
					environmentId: env.environmentId,
					appName: app.name,
					sourceLabel,
				});
			}
		}
	}
	return out;
}