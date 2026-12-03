/** Minimal fields required for serverless static clone/build/publish. */
export type ProjectDeployUnit = {
	projectId: string;
	name: string;
	appName: string;
	sourceType:
		| "docker"
		| "git"
		| "github"
		| "gitlab"
		| "bitbucket"
		| "gitea"
		| "drop"
		| "cli"
		| "studio";
	buildType:
		| "dockerfile"
		| "heroku_buildpacks"
		| "paketo_buildpacks"
		| "nixpacks"
		| "static"
		| "railpack";
	buildPath: string | null;
	owner: string | null;
	repository: string | null;
	branch: string | null;
	githubId: string | null;
	enableSubmodules: boolean;
	ownerUserId: string;
	organizationId: string | null;
};