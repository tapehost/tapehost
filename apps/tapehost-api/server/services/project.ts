export {
	assertUserCanAccessProject,
	createProject,
	deleteProject,
	findProjectById,
	findProjectDeployUnit,
	listProjectsForAccount,
	updateProjectById,
	updateProjectStatus,
	validUniqueServerAppName,
	type Project,
	type ProjectScope,
} from "../../../../packages/server/src/services/project";

/** Legacy Dokploy service listings — serverless UI no longer uses environments. */
export const serviceColumns = {
	name: true,
	description: true,
	appName: true,
	createdAt: true,
	serverId: true,
	applicationStatus: true,
} as const;