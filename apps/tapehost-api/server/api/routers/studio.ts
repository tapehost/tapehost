import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "@/server/api/trpc";
import {
	appendStudioChatMessages,
	assertStudioProject,
	autoNameStudio,
	createStudioChat,
	createStudioSession,
	getStudioChat,
	getStudioSession,
	listStudioSessions,
} from "@/server/services/studio-session";
import {
	ensureProjectVercelSandbox,
	getStudioSandboxRow,
	killProjectVercelSandbox,
} from "@/server/services/studio-vercel-sandbox";
import { exportStudioSandboxZip } from "@/server/services/studio-sandbox-export";
import {
	getActiveStudioExecutionForChat,
	getStudioExecutionForOrg,
	listExecutionEventsSince,
	resumeStudioExecution,
	startStudioExecution,
} from "@/server/services/studio-execution";
import { createQueuedDeployment } from "@/server/services/deployment";
import {
	assertValidCliZipBuffer,
	writeStagedCliZip,
	stagedCliZipExists,
} from "@/server/services/cli-source-staging";
import { enqueuePostgresDeploymentJob } from "@/server/queues/postgres-deployment-queue";
import { apiDeployProject } from "@tapehost/server/db/schema";
import type { DeploymentJob } from "@/server/queues/queue-types";

const requireOrg = (organizationId: string | null | undefined): string => {
	if (!organizationId?.trim()) {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "Active organization required",
		});
	}
	return organizationId;
};

export const studioRouter = createTRPCRouter({
	list: protectedProcedure.query(async ({ ctx }) => {
		const organizationId = requireOrg(ctx.session.activeOrganizationId);
		return listStudioSessions({
			ownerUserId: ctx.user.id,
			organizationId,
		});
	}),

	create: protectedProcedure
		.input(
			z.object({
				name: z.string().min(1).max(128).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			return createStudioSession(
				{
					ownerUserId: ctx.user.id,
					organizationId,
				},
				{ name: input.name },
			);
		}),

	get: protectedProcedure
		.input(z.object({ projectId: z.string().min(1) }))
		.query(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			return getStudioSession(input.projectId, organizationId);
		}),

	createChat: protectedProcedure
		.input(
			z.object({
				projectId: z.string().min(1),
				title: z.string().min(1).max(128).optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			return createStudioChat(input.projectId, organizationId, input.title);
		}),

	getChat: protectedProcedure
		.input(z.object({ chatId: z.string().min(1) }))
		.query(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			return getStudioChat(input.chatId, organizationId);
		}),

	appendMessages: protectedProcedure
		.input(
			z.object({
				chatId: z.string().min(1),
				title: z.string().min(1).max(128).optional(),
				messages: z.array(
					z.object({
						id: z.string().min(1),
						role: z.enum(["user", "ai", "system", "error"]),
						content: z.string(),
						files: z.array(z.string()).optional(),
					}),
				),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			return appendStudioChatMessages(
				input.chatId,
				organizationId,
				input.messages,
				input.title,
			);
		}),

	autoName: protectedProcedure
		.input(
			z.object({
				projectId: z.string().min(1),
				chatId: z.string().min(1),
				prompt: z.string().min(1).max(2000),
				renameProject: z.boolean().default(false),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			return autoNameStudio({
				projectId: input.projectId,
				chatId: input.chatId,
				organizationId,
				prompt: input.prompt,
				renameProject: input.renameProject,
			});
		}),

	startExecution: protectedProcedure
		.input(
			z.object({
				projectId: z.string().min(1),
				chatId: z.string().min(1),
				prompt: z.string().min(1).max(8000),
				isEdit: z.boolean().default(false),
				assistantMessageId: z.string().min(1),
				userMessage: z.object({
					id: z.string().min(1),
					role: z.enum(["user", "ai", "system", "error"]),
					content: z.string(),
					files: z.array(z.string()).optional(),
				}),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			return startStudioExecution({
				projectId: input.projectId,
				chatId: input.chatId,
				organizationId,
				userId: ctx.user.id,
				prompt: input.prompt,
				isEdit: input.isEdit,
				assistantMessageId: input.assistantMessageId,
				userMessage: input.userMessage,
			});
		}),

	getExecution: protectedProcedure
		.input(z.object({ executionId: z.string().min(1) }))
		.query(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			return getStudioExecutionForOrg(input.executionId, organizationId);
		}),

	getActiveExecution: protectedProcedure
		.input(z.object({ chatId: z.string().min(1) }))
		.query(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			const row = await getActiveStudioExecutionForChat(input.chatId);
			if (!row) return null;
			await assertStudioProject(row.projectId, organizationId);
			return row;
		}),

	listExecutionEvents: protectedProcedure
		.input(
			z.object({
				executionId: z.string().min(1),
				afterSeq: z.number().int().min(0).default(0),
			}),
		)
		.query(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			await getStudioExecutionForOrg(input.executionId, organizationId);
			return listExecutionEventsSince(input.executionId, input.afterSeq);
		}),

	resumeExecution: protectedProcedure
		.input(z.object({ executionId: z.string().min(1) }))
		.mutation(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			return resumeStudioExecution(input.executionId, organizationId);
		}),

	sandbox: protectedProcedure
		.input(z.object({ projectId: z.string().min(1) }))
		.query(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			await assertStudioProject(input.projectId, organizationId);
			const row = await getStudioSandboxRow(input.projectId);
			if (!row || row.status !== "running") {
				return null;
			}
			return {
				sandboxId: row.vercelSandboxId,
				previewUrl: row.previewUrl,
				provider: row.provider,
				lastActivityAt: row.lastActivityAt,
			};
		}),

	ensureSandbox: protectedProcedure
		.input(z.object({ projectId: z.string().min(1) }))
		.mutation(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			await assertStudioProject(input.projectId, organizationId);
			return ensureProjectVercelSandbox({
				userId: ctx.user.id,
				organizationId,
				projectId: input.projectId,
			});
		}),

	killSandbox: protectedProcedure
		.input(z.object({ projectId: z.string().min(1) }))
		.mutation(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			await assertStudioProject(input.projectId, organizationId);
			await killProjectVercelSandbox({
				userId: ctx.user.id,
				organizationId,
				projectId: input.projectId,
			});
			return { ok: true };
		}),

	publish: protectedProcedure.input(apiDeployProject)
		.mutation(async ({ input, ctx }) => {
			const organizationId = requireOrg(ctx.session.activeOrganizationId);
			await assertStudioProject(input.projectId, organizationId);

			const { validateDeploymentGasEnqueue } = await import(
				"@tapehost/server/lib/operator-publishing/validate-deployment-gas-enqueue"
			);
			try {
				await validateDeploymentGasEnqueue({
					projectId: input.projectId,
					customerUserId: ctx.user.id,
					gasPreflightAck: input.gasPreflightAck,
					networkProfile: input.networkProfile,
				});
			} catch (error) {
				const message =
					error instanceof Error
						? error.message
						: "deployment gas preflight failed";
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message,
				});
			}

			const deployment = await createQueuedDeployment({
				projectId: input.projectId,
				title: input.title || "Studio publish",
				description: input.description || "Published from Studio",
				targetNetworkProfile: input.networkProfile,
				source: "studio",
			});

			const zip = await exportStudioSandboxZip({
				userId: ctx.user.id,
				organizationId,
				projectId: input.projectId,
			});
			assertValidCliZipBuffer(zip);
			await writeStagedCliZip(deployment.deploymentId, zip);

			if (!(await stagedCliZipExists(deployment.deploymentId))) {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "Failed to stage Studio source",
				});
			}

			const jobData: DeploymentJob = {
				projectId: input.projectId,
				titleLog: input.title || "Studio publish",
				descriptionLog: "Published from Tapehost Studio",
				type: "deploy",
				applicationType: "project",
				gasPreflightAck: input.gasPreflightAck,
				networkProfile: input.networkProfile,
			};
			await enqueuePostgresDeploymentJob(jobData, {
				deploymentId: deployment.deploymentId,
			});

			return { deploymentId: deployment.deploymentId };
		}),
});