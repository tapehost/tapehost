import { OperatorWalletCustomerService } from "@tapehost/server/lib/operator-wallet/customer-service";
import { runDeploymentGasPreflight } from "@tapehost/server/lib/operator-publishing/deployment-gas-preflight";
import { recordDeploymentGasPreflight } from "@tapehost/server/lib/operator-publishing/deployment-gas-record";
import { db } from "@tapehost/server/db";
import { projects } from "@tapehost/server/db/schema";
import { assertUserCanAccessProject } from "@tapehost/server/services/project";
import { eq } from "drizzle-orm";
import {
	MAINNET_DEPLOY_UNAVAILABLE_MESSAGE,
	assertMainnetForkDeployRequestedAllowed,
} from "@tapehost/server/lib/deweb-publish/deployment-networks";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const customerService = new OperatorWalletCustomerService();

const fileInput = z.object({
	path: z.string().optional(),
	sizeBytes: z.number().int().nonnegative(),
});

export const deploymentGasRouter = createTRPCRouter({
	preflight: protectedProcedure
		.input(
			z.object({
				projectId: z.string().min(1),
				deploymentId: z.string().min(1).optional(),
				files: z.array(fileInput).optional(),
				proceedDespiteLowBalance: z.boolean().optional(),
				networkProfile: z
					.enum(["operator-testnet-1952", "operator-mainnet-fork"])
					.optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			try {
				assertMainnetForkDeployRequestedAllowed(input.networkProfile);
			} catch (error) {
				const message =
					error instanceof Error ? error.message : MAINNET_DEPLOY_UNAVAILABLE_MESSAGE;
				throw new TRPCError({
					code:
						message === MAINNET_DEPLOY_UNAVAILABLE_MESSAGE
							? "BAD_REQUEST"
							: "INTERNAL_SERVER_ERROR",
					message,
				});
			}

			const project = await db.query.projects.findFirst({
				where: eq(projects.projectId, input.projectId),
			});
			if (!project) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Project not found",
				});
			}
			assertUserCanAccessProject(project, ctx.session.activeOrganizationId);
			if (project.buildType !== "static") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Gas preflight applies to static DeWEB projects only",
				});
			}

			const deployUnitId = input.projectId;
			const deploymentId = input.deploymentId ?? `preflight-${ctx.user.id}`;
			const preflight = await runDeploymentGasPreflight({
				applicationId: deployUnitId,
				projectId: input.projectId,
				deploymentId,
				customerUserId: ctx.user.id,
				customerService,
				files: input.files,
				networkProfile: input.networkProfile,
			});

			const recordId = await recordDeploymentGasPreflight({
				applicationId: deployUnitId,
				deploymentId: input.deploymentId,
				customerUserId: ctx.user.id,
				preflight,
				acknowledgedRisk: input.proceedDespiteLowBalance,
			});

			return {
				...preflight,
				recordId,
				requiresAcknowledgement:
					preflight.warnRecommended &&
					preflight.estimate.status === "ok" &&
					!input.proceedDespiteLowBalance,
			};
		}),
});