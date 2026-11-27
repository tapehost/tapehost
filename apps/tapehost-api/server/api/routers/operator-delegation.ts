import { TapekitOperatorDelegationService } from "@/server/lib/tapekit-operator-delegation/service";
import {
	TapekitOperatorDelegationOnChainError,
	TapekitOperatorDelegationUnauthorizedError,
} from "@/server/lib/tapekit-operator-delegation/errors";
import { TRPCError } from "@trpc/server";
import { getAddress, isAddress } from "viem";
import { z } from "zod";
import { checkServicePermissionAndAccess } from "@tapehost/server/services/permission";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const service = new TapekitOperatorDelegationService();

function mapDelegationError(err: unknown): never {
	if (err instanceof TapekitOperatorDelegationUnauthorizedError) {
		throw new TRPCError({ code: "FORBIDDEN", message: err.message });
	}
	if (err instanceof TapekitOperatorDelegationOnChainError) {
		throw new TRPCError({ code: "BAD_REQUEST", message: err.message });
	}
	throw err;
}

const applicationIdInput = z.object({
	applicationId: z.string().min(1),
});

export const operatorDelegationRouter = createTRPCRouter({
	scope: protectedProcedure
		.input(applicationIdInput)
		.query(async ({ ctx, input }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				deployment: ["read"],
			});
			try {
				return await service.getScopeForApplication({
					applicationId: input.applicationId,
					authenticatedUserId: ctx.user.id,
				});
			} catch (err) {
				mapDelegationError(err);
			}
		}),

	buildGrant: protectedProcedure
		.input(
			applicationIdInput.extend({
				ttlSeconds: z.number().int().positive(),
				holderAddress: z.string().refine((v) => isAddress(v), "invalid holder address"),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				deployment: ["update"],
			});
			try {
				const scope = await service.getScopeForApplication({
					applicationId: input.applicationId,
					authenticatedUserId: ctx.user.id,
				});
				return service.buildGrantTransaction({
					scope,
					ttlSeconds: input.ttlSeconds,
					holderAddress: getAddress(input.holderAddress),
				});
			} catch (err) {
				mapDelegationError(err);
			}
		}),

	confirmGrant: protectedProcedure
		.input(
			applicationIdInput.extend({
				holderAddress: z.string().refine((v) => isAddress(v), "invalid holder address"),
				grantTxHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
				ttlSeconds: z.number().int().positive(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				deployment: ["update"],
			});
			try {
				return await service.confirmGrantTransaction({
					applicationId: input.applicationId,
					authenticatedUserId: ctx.user.id,
					holderAddress: getAddress(input.holderAddress),
					grantTxHash: input.grantTxHash,
					ttlSeconds: input.ttlSeconds,
				});
			} catch (err) {
				mapDelegationError(err);
			}
		}),

	buildRevoke: protectedProcedure
		.input(applicationIdInput)
		.mutation(async ({ ctx, input }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				deployment: ["update"],
			});
			try {
				const scope = await service.getScopeForApplication({
					applicationId: input.applicationId,
					authenticatedUserId: ctx.user.id,
				});
				return service.buildRevokeTransaction(scope);
			} catch (err) {
				mapDelegationError(err);
			}
		}),

	confirmRevoke: protectedProcedure
		.input(
			applicationIdInput.extend({
				holderAddress: z.string().refine((v) => isAddress(v), "invalid holder address"),
				revokeTxHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				deployment: ["update"],
			});
			try {
				return await service.confirmRevokeTransaction({
					applicationId: input.applicationId,
					authenticatedUserId: ctx.user.id,
					holderAddress: getAddress(input.holderAddress),
					revokeTxHash: input.revokeTxHash,
				});
			} catch (err) {
				mapDelegationError(err);
			}
		}),

	reconcile: protectedProcedure
		.input(applicationIdInput)
		.mutation(async ({ ctx, input }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				deployment: ["read"],
			});
			return await service.reconcileForApplication(input.applicationId);
		}),

	status: protectedProcedure
		.input(applicationIdInput)
		.query(async ({ ctx, input }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				deployment: ["read"],
			});
			await service.reconcileForApplication(input.applicationId);
			return await service.getRecordForApplication(input.applicationId);
		}),
});