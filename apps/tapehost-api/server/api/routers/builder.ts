import {
	addNewEnvironment,
	addNewProject,
	addNewService,
	checkProjectAccess,
	checkServiceAccess,
	createProject,
	findGithubById,
} from "@tapehost/server";
import { IS_SERVERLESS } from "@tapehost/server/runtime/serverless";
import { slugify } from "@/lib/slug";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import { audit } from "@/server/api/utils/audit";
import {
	consumeBuilderGeneration,
	getBuilderQuota,
} from "@/server/services/builder-usage";
import { createGithubRepoWithFiles } from "@/server/services/github-studio-publish";
import {
	createApplication,
	findApplicationById,
	updateApplication,
} from "@/server/services/application";
import type { DeploymentJob } from "@/server/queues/queue-types";
import { myQueue } from "@/server/queues/queueSetup";

const studioFileSchema = z.object({
	path: z.string().min(1).max(512),
	content: z.string().max(512_000),
});

const publishSchema = z.object({
	githubId: z.string().min(1),
	owner: z.string().min(1),
	projectName: z.string().min(1).max(120),
	buildPath: z.string().default("/"),
	branch: z.string().default("main"),
	files: z.array(studioFileSchema).min(1).max(200),
});

export const builderRouter = createTRPCRouter({
	quota: protectedProcedure.query(async ({ ctx }) => {
		return getBuilderQuota(ctx.session.activeOrganizationId);
	}),

	consumeGeneration: protectedProcedure.mutation(async ({ ctx }) => {
		return consumeBuilderGeneration(ctx.session.activeOrganizationId);
	}),

	publish: protectedProcedure
		.input(publishSchema)
		.mutation(async ({ ctx, input }) => {
			await checkProjectAccess(ctx, "create");

			const githubRow = await findGithubById(input.githubId);
			if (
				githubRow.gitProvider?.organizationId !==
				ctx.session.activeOrganizationId
			) {
				throw new TRPCError({
					code: "UNAUTHORIZED",
					message: "Invalid GitHub provider",
				});
			}

			const resolvedOwner = input.owner;
			if (!resolvedOwner) {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: "GitHub provider has no owner",
				});
			}

			const repoName = slugify(`tapehost-studio-${input.projectName}`).slice(
				0,
				80,
			);

			await createGithubRepoWithFiles({
				github: githubRow,
				owner: resolvedOwner,
				repoName,
				files: input.files,
				branch: input.branch,
			});

			const projectBundle = await createProject(
				{ name: input.projectName, description: "Created from Tapehost Studio" },
				ctx.session.activeOrganizationId,
			);
			await addNewProject(ctx, projectBundle.project.projectId);
			await addNewEnvironment(ctx, projectBundle.environment.environmentId);

			const appSlug = slugify(input.projectName);
			const newApplication = await createApplication({
				name: input.projectName,
				appName: appSlug,
				description:
					"Static frontend: build with tapehost-build, publish to TapeOut DeWEB.",
				environmentId: projectBundle.environment.environmentId,
				buildType: "static",
				sourceType: "github",
			});

			await updateApplication(newApplication.applicationId, {
				repository: repoName,
				branch: input.branch,
				sourceType: "github",
				owner: resolvedOwner,
				buildPath: input.buildPath,
				githubId: input.githubId,
				watchPaths: [],
				triggerType: "push",
				enableSubmodules: false,
			});

			await addNewService(ctx, newApplication.applicationId);
			await checkServiceAccess(ctx, projectBundle.project.projectId, "create");

			const jobData: DeploymentJob = {
				applicationId: newApplication.applicationId,
				titleLog: "Studio publish deployment",
				descriptionLog: "Initial deploy after Tapehost Studio publish",
				type: "deploy",
				applicationType: "application",
				server: false,
			};

			if (IS_SERVERLESS) {
				const { validateDeploymentGasEnqueue } = await import(
					"@tapehost/server/lib/operator-publishing/validate-deployment-gas-enqueue"
				);
				await validateDeploymentGasEnqueue({
					applicationId: newApplication.applicationId,
					customerUserId: ctx.user.id,
				});
			}

			await myQueue.add("deployments", { ...jobData }, {
				removeOnComplete: true,
				removeOnFail: true,
			});

			const application = await findApplicationById(newApplication.applicationId);

			await audit(ctx, {
				action: "create",
				resourceType: "project",
				resourceId: projectBundle.project.projectId,
				resourceName: input.projectName,
			});
			await audit(ctx, {
				action: "deploy",
				resourceType: "application",
				resourceId: application.applicationId,
				resourceName: application.appName,
			});

			return {
				projectId: projectBundle.project.projectId,
				applicationId: application.applicationId,
				repository: `${resolvedOwner}/${repoName}`,
				branch: input.branch,
			};
		}),
});