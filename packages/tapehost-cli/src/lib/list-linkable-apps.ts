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
	}
	return out;
}