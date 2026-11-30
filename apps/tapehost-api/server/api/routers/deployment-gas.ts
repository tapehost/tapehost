import { OperatorWalletCustomerService } from "@tapehost/server/lib/operator-wallet/customer-service";
import { runDeploymentGasPreflight } from "@tapehost/server/lib/operator-publishing/deployment-gas-preflight";
import { recordDeploymentGasPreflight } from "@tapehost/server/lib/operator-publishing/deployment-gas-record";
import { db } from "@tapehost/server/db";
import { projects } from "@tapehost/server/db/schema";
import { findApplicationById } from "@/server/services/application";
import { eq } from "drizzle-orm";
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
				applicationId: z.string().min(1).optional(),
				projectId: z.string().min(1).optional(),
				deploymentId: z.string().min(1).optional(),
				files: z.array(fileInput).optional(),
				proceedDespiteLowBalance: z.boolean().optional(),
				networkProfile: z
					.enum(["operator-testnet-1952", "operator-mainnet-fork"])
					.optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			if (!input.applicationId && !input.projectId) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "applicationId or projectId is required",
				});
			}
			if (input.projectId) {
				const project = await db.query.projects.findFirst({
					where: eq(projects.projectId, input.projectId),
					columns: { buildType: true },
				});
				if (!project) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "Project not found",
					});
				}
				if (project.buildType !== "static") {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Gas preflight applies to static DeWEB projects only",
					});
				}
			} else if (input.applicationId) {
				const app = await findApplicationById(input.applicationId);
				if (app.buildType !== "static") {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Gas preflight applies to static DeWEB applications only",
					});
				}
			}

			const deployUnitId = input.projectId ?? input.applicationId!;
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