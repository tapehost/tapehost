import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@tapehost/server/db";
import { applications, environments, projects } from "@tapehost/server/db/schema";
import { IS_SERVERLESS } from "@tapehost/server/runtime/serverless";
import {
	addNewEnvironment,
	addNewProject,
	addNewService,
} from "./permission";
import {
	createApplication,
	findApplicationById,
	updateApplication,
} from "./application";
import { createProject } from "./project";

export type PermissionCtx = {
	session: { activeOrganizationId: string };
	user: { id: string; ownerId: string; role: "member" | "admin" | "owner" };
};

const slugName = (name: string) =>
	name
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 48) || "app";

export async function ensureCliProject(
	ctx: PermissionCtx,
	input: {
		name: string;
		buildPath?: string;
	},
) {
	if (!IS_SERVERLESS) {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "CLI-first deploy requires serverless Tapehost",
		});
	}
	const orgId = ctx.session.activeOrganizationId;

	const projectName = input.name.trim();
	if (!projectName) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Project name is required",
		});
	}

	// Avoid Drizzle relational loads on `application`: Postgres json_build_array caps at 100 args.
	const existingProject = await db.query.projects.findFirst({
		where: and(
			eq(projects.organizationId, orgId),
			eq(projects.name, projectName),
		),
		columns: { projectId: true },
	});

	if (existingProject) {
		const envRows = await db.query.environments.findMany({
			where: eq(environments.projectId, existingProject.projectId),
			columns: { environmentId: true, isDefault: true },
			orderBy: [desc(environments.isDefault)],
		});
		if (envRows.length) {
			const env = envRows.find((e) => e.isDefault) ?? envRows[0]!;
			const [cliApp] = await db
				.select({ applicationId: applications.applicationId })
				.from(applications)
				.where(
					and(
						eq(applications.environmentId, env.environmentId),
						eq(applications.sourceType, "cli"),
					),
				)
				.limit(1);

			if (cliApp) {
				await addNewService(ctx, cliApp.applicationId);
				return {
					projectId: existingProject.projectId,
					environmentId: env.environmentId,
					applicationId: cliApp.applicationId,
					created: false as const,
				};
			}

			const appSlug = slugName(projectName);
			const app = await createApplication({
				name: projectName,
				appName: appSlug,
				description:
					"Static frontend: deploy from CLI, connect Git later in the dashboard.",
				environmentId: env.environmentId,
				buildType: "static",
				sourceType: "cli",
			});
			await updateApplication(app.applicationId, {
				sourceType: "cli",
				autoDeploy: false,
				buildPath: input.buildPath?.trim() || "/",
			});
			await addNewService(ctx, app.applicationId);
			return {
				projectId: existingProject.projectId,
				environmentId: env.environmentId,
				applicationId: app.applicationId,
				created: true as const,
			};
		}
	}

	const created = await createProject(
		{ name: projectName, description: "" },
		orgId,
	);
	await addNewProject(ctx, created.project.projectId);
	await addNewEnvironment(ctx, created.environment.environmentId);

	const appSlug = slugName(projectName);
	const app = await createApplication({
		name: projectName,
		appName: appSlug,
		description:
			"Static frontend: deploy from CLI, connect Git later in the dashboard.",
		environmentId: created.environment.environmentId,
		buildType: "static",
		sourceType: "cli",
	});
	await updateApplication(app.applicationId, {
		sourceType: "cli",
		autoDeploy: false,
		buildPath: input.buildPath?.trim() || "/",
	});
	await addNewService(ctx, app.applicationId);
	await findApplicationById(app.applicationId);

	return {
		projectId: created.project.projectId,
		environmentId: created.environment.environmentId,
		applicationId: app.applicationId,
		created: true as const,
	};
}