import type { TapehostClient } from "./trpc";

export type LinkableProject = {
	projectId: string;
	projectName: string;
	sourceLabel: string;
};

function sourceLabelForProject(project: {
	sourceType?: string | null;
	owner?: string | null;
	repository?: string | null;
}): string {
	if (project.sourceType === "cli") {
		return "CLI";
	}
	if (
		project.sourceType === "github" &&
		project.owner &&
		project.repository
	) {
		return `${project.owner}/${project.repository}`;
	}
	return project.sourceType?.trim() || "project";
}

export async function listLinkableProjects(
	client: TapehostClient,
): Promise<LinkableProject[]> {
	const projects = await client.project.all.query();
	const out: LinkableProject[] = [];
	for (const project of projects) {
		const topLevel = (project as { sourceType?: string | null }).sourceType;
		if (topLevel) {
			out.push({
				projectId: project.projectId,
				projectName: project.name,
				sourceLabel: sourceLabelForProject(
					project as {
						sourceType?: string | null;
						owner?: string | null;
						repository?: string | null;
					},
				),
			});
			continue;
		}
		let linked = false;
		for (const env of project.environments ?? []) {
			for (const app of env.applications ?? []) {
				linked = true;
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
					projectId: project.projectId,
					projectName: `${project.name} / ${app.name}`,
					sourceLabel,
				});
			}
		}
		if (!linked) {
			out.push({
				projectId: project.projectId,
				projectName: project.name,
				sourceLabel: "project",
			});
		}
	}
	const byId = new Map<string, LinkableProject>();
	for (const row of out) {
		if (!byId.has(row.projectId)) {
			byId.set(row.projectId, row);
		}
	}
	return [...byId.values()];
}