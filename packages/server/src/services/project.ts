import { db } from "@tapehost/server/db";
import {
	type apiCreateProject,
	deployments,
	github,
	projectTags,
	projects,
} from "@tapehost/server/db/schema";
import { buildAppName } from "@tapehost/server/db/schema/utils";
import type { ProjectDeployUnit } from "@tapehost/server/types/deploy-unit";
import { TRPCError } from "@trpc/server";
import { desc, eq } from "drizzle-orm";
import type { z } from "zod";

export type Project = typeof projects.$inferSelect;

export type ProjectScope = {
	ownerUserId: string;
	organizationId: string;
};

const tapeoutDefaults = (
	kind: NonNullable<z.infer<typeof apiCreateProject>["tapeoutServiceKind"]>,
) => {
	if (kind === "deweb_frontend") {
		return {
			buildType: "static" as const,
			sourceType: "github" as const,
			description:
				"Static frontend: build with tapehost-build, publish to TapeOut DeWEB.",
		};
	}
	return {
		buildType: "static" as const,
		sourceType: "github" as const,
		description: "TapeOut circuit package: build artifacts published on-chain.",
	};
};

export const createProject = async (
	input: z.infer<typeof apiCreateProject>,
	scope: ProjectScope,
) => {
	if (!scope.organizationId?.trim()) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Select an organization before creating a project",
		});
	}
	const appName = buildAppName("app");
	const kind = input.tapeoutServiceKind;
	const defaults = kind ? tapeoutDefaults(kind) : null;

	const newProject = await db
		.insert(projects)
		.values({
			name: input.name,
			description:
				input.description?.trim() ||
				defaults?.description ||
				input.description ||
				"",
			env: input.env ?? "",
			ownerUserId: scope.ownerUserId,
			organizationId: scope.organizationId,
			appName,
			sourceType: input.sourceType ?? defaults?.sourceType ?? "github",
			buildType: input.buildType ?? defaults?.buildType ?? "static",
		})
		.returning()
		.then((value) => value[0]);

	if (!newProject) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Error creating the project",
		});
	}

	return { project: newProject };
};

export const findProjectById = async (projectId: string) => {
	const project = await db.query.projects.findFirst({
		where: eq(projects.projectId, projectId),
	});
	if (!project) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Project not found",
		});
	}

	// Load children with explicit queries — nested `with.deployments` trips Drizzle
	// relation resolution (referencedTable) on partially-null deployment FKs.
	const [projectDeployments, tagsForProject, githubProvider] = await Promise.all([
		db
			.select()
			.from(deployments)
			.where(eq(deployments.projectId, projectId))
			.orderBy(desc(deployments.createdAt))
			.limit(20),
		db.query.projectTags.findMany({
			where: eq(projectTags.projectId, projectId),
			with: { tag: true },
		}),
		project.githubId
			? db.query.github.findFirst({
					where: eq(github.githubId, project.githubId),
				})
			: Promise.resolve(null),
	]);

	return {
		...project,
		deployments: projectDeployments,
		projectTags: tagsForProject,
		github: githubProvider,
	};
};

export const findProjectDeployUnit = async (
	projectId: string,
): Promise<ProjectDeployUnit> => {
	const project = await db.query.projects.findFirst({
		where: eq(projects.projectId, projectId),
	});
	if (!project) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Project not found",
		});
	}
	return {
		projectId: project.projectId,
		name: project.name,
		appName: project.appName,
		sourceType: project.sourceType,
		buildType: project.buildType,
		buildPath: project.buildPath,
		owner: project.owner,
		repository: project.repository,
		branch: project.branch,
		githubId: project.githubId,
		enableSubmodules: project.enableSubmodules,
		ownerUserId: project.ownerUserId,
		organizationId: project.organizationId,
	};
};

export const updateProjectStatus = async (
	projectId: string,
	status: Project["deployStatus"],
) => {
	await db
		.update(projects)
		.set({ deployStatus: status })
		.where(eq(projects.projectId, projectId));
};

export const assertUserCanAccessProject = (
	project: Pick<Project, "organizationId">,
	activeOrganizationId: string,
) => {
	if (!activeOrganizationId?.trim()) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "No active organization",
		});
	}
	if (project.organizationId !== activeOrganizationId) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "You do not have access to this project",
		});
	}
};

export const listProjectsForAccount = async (activeOrganizationId: string) => {
	if (!activeOrganizationId?.trim()) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "No active organization",
		});
	}
	return db.query.projects.findMany({
		where: eq(projects.organizationId, activeOrganizationId),
		orderBy: [desc(projects.createdAt)],
	});
};

export const deleteProject = async (projectId: string) => {
	const project = await db
		.delete(projects)
		.where(eq(projects.projectId, projectId))
		.returning()
		.then((res) => res[0]);

	if (!project) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Project not found",
		});
	}
	return project;
};

export const validUniqueServerAppName = async (appName: string) => {
	const existing = await db.query.projects.findFirst({
		where: eq(projects.appName, appName),
		columns: { projectId: true },
	});
	return !existing;
};

export const updateProjectById = async (
	projectId: string,
	data: Partial<Project>,
) => {
	const updated = await db
		.update(projects)
		.set(data)
		.where(eq(projects.projectId, projectId))
		.returning()
		.then((res) => res[0]);
	if (!updated) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Project not found",
		});
	}
	return updated;
};