import {
	OperatorWalletAdminRecoveryService,
	OperatorWalletCustomerService,
} from "@tapehost/server/lib/operator-wallet/customer-service";
import {
	OperatorWalletAddressMismatchError,
	OperatorWalletChainMismatchError,
	OperatorWalletCorruptedError,
	OperatorWalletDisabledRecoveryError,
	OperatorWalletEncryptionConfigError,
	OperatorWalletLifecycleError,
	OperatorWalletNotFoundError,
	OperatorWalletProvisionError,
	OperatorWalletUnsupportedChainError,
	OperatorWalletTransferError,
} from "@tapehost/server/lib/operator-wallet/errors";
import { transferOperatorFunds } from "@tapehost/server/lib/operator-wallet/transfer-funds";
import { DEPLOYABLE_DEWEB_NETWORK_PROFILES } from "@tapehost/server/lib/deweb-publish/network";
import { resolveAuthenticatedOperatorBalanceSnapshot } from "@tapehost/server/lib/operator-wallet/balance-snapshot";
import { resolveCustomerUserIdForOrganization } from "@tapehost/server/lib/operator-wallet/customer-resolution";
import { IS_SERVERLESS } from "@/server/runtime/serverless";
import { operatorWalletSupportReference } from "@tapehost/server/lib/operator-wallet/support-reference";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { adminProcedure, createTRPCRouter, protectedProcedure } from "../trpc";

function mapOperatorWalletError(err: unknown): never {
	if (err instanceof OperatorWalletUnsupportedChainError) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: err.message,
		});
	}
	if (
		err instanceof OperatorWalletChainMismatchError ||
		err instanceof OperatorWalletDisabledRecoveryError
	) {
		throw new TRPCError({
			code: "CONFLICT",
			message: err.message,
		});
	}
	if (
		err instanceof OperatorWalletCorruptedError ||
		err instanceof OperatorWalletAddressMismatchError
	) {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: err.message,
		});
	}
	if (err instanceof OperatorWalletNotFoundError) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: err.message,
		});
	}
	if (err instanceof OperatorWalletProvisionError) {
		throw new TRPCError({
			code: "CONFLICT",
			message: err.message,
		});
	}
	if (err instanceof OperatorWalletEncryptionConfigError) {
		throw new TRPCError({
			code: "INTERNAL_SERVER_ERROR",
			message: "operator wallet encryption is not configured",
		});
	}
	if (
		err instanceof OperatorWalletTransferError ||
		(err instanceof Error && err.name === "OperatorWalletTransferError")
	) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: err.message,
		});
	}
	if (err instanceof OperatorWalletLifecycleError) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: err.message,
		});
	}
	throw err;
}

const customerService = new OperatorWalletCustomerService();
const adminRecoveryService = new OperatorWalletAdminRecoveryService();

async function resolveOperatorCustomerUserId(ctx: {
	user: { id: string };
	session: { activeOrganizationId: string };
}) {
	if (IS_SERVERLESS && ctx.session.activeOrganizationId) {
		return resolveCustomerUserIdForOrganization(
			ctx.session.activeOrganizationId,
		);
	}
	return ctx.user.id;
}

function assertOperatorWalletMutationAllowed(
	ctx: { user: { id: string } },
	customerUserId: string,
) {
	if (IS_SERVERLESS && customerUserId !== ctx.user.id) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only the organization owner can manage the operator wallet",
		});
	}
}

export const operatorWalletRouter = createTRPCRouter({
	get: protectedProcedure.query(async ({ ctx }) => {
		try {
			const customerUserId = await resolveOperatorCustomerUserId(ctx);
			return await customerService.getForAuthenticatedCustomer(customerUserId);
		} catch (err) {
			mapOperatorWalletError(err);
		}
	}),

	ensureReady: protectedProcedure.mutation(async ({ ctx }) => {
		try {
			const customerUserId = await resolveOperatorCustomerUserId(ctx);
			assertOperatorWalletMutationAllowed(ctx, customerUserId);
			const wallet =
				await customerService.ensureForAuthenticatedCustomer(customerUserId);
			return {
				wallet,
				supportReference: operatorWalletSupportReference(customerUserId),
			};
		} catch (err) {
			const ref = operatorWalletSupportReference(ctx.user.id);
			if (err instanceof OperatorWalletEncryptionConfigError) {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: `${err.message} (ref ${ref})`,
				});
			}
			if (err instanceof OperatorWalletDisabledRecoveryError) {
				throw new TRPCError({
					code: "CONFLICT",
					message: `${err.message} (ref ${ref})`,
				});
			}
			if (err instanceof OperatorWalletCorruptedError) {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: `${err.message} (ref ${ref})`,
				});
			}
			mapOperatorWalletError(err);
		}
	}),

	balance: protectedProcedure.query(async ({ ctx }) => {
		try {
			const customerUserId = await resolveOperatorCustomerUserId(ctx);
			return await resolveAuthenticatedOperatorBalanceSnapshot(
				customerUserId,
				customerService,
			);
		} catch (err) {
			mapOperatorWalletError(err);
		}
	}),

	transfer: protectedProcedure
		.input(
			z.object({
				to: z.string().trim().min(1),
				amountWei: z
					.string()
					.trim()
					.regex(/^\d+$/, "amount must be a wei integer"),
				networkProfile: z.enum(DEPLOYABLE_DEWEB_NETWORK_PROFILES).optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			try {
				const customerUserId = await resolveOperatorCustomerUserId(ctx);
				assertOperatorWalletMutationAllowed(ctx, customerUserId);
				const wallet =
					await customerService.getForAuthenticatedCustomer(customerUserId);
				if (!wallet) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "no active operator wallet",
					});
				}
				return await transferOperatorFunds({
					customerUserId,
					actorUserId: ctx.user.id,
					wallet,
					to: input.to,
					amountWei: BigInt(input.amountWei),
					networkProfile: input.networkProfile,
				});
			} catch (err) {
				mapOperatorWalletError(err);
			}
		}),

	balances: protectedProcedure.query(async ({ ctx }) => {
		try {
			const customerUserId = await resolveOperatorCustomerUserId(ctx);
			const wallet =
				await customerService.getForAuthenticatedCustomer(customerUserId);
			if (!wallet) {
				return null;
			}
			const { listDeploymentNetworks } = await import(
				"@tapehost/server/lib/deweb-publish/deployment-networks"
			);
			const { fetchOperatorWalletBalanceSnapshot } = await import(
				"@tapehost/server/lib/operator-wallet/balance-snapshot"
			);
			const networks = listDeploymentNetworks();
			const snapshots = await Promise.all(
				networks.map((net) =>
					fetchOperatorWalletBalanceSnapshot(wallet, {
						networkProfile: net.networkProfile,
					}),
				),
			);
			return {
				operatorAddress: wallet.operatorAddress,
				chainId: wallet.chainId,
				snapshots,
			};
		} catch (err) {
			mapOperatorWalletError(err);
		}
	}),

	disable: protectedProcedure.mutation(async ({ ctx }) => {
		try {
			const customerUserId = await resolveOperatorCustomerUserId(ctx);
			assertOperatorWalletMutationAllowed(ctx, customerUserId);
			await customerService.disableForAuthenticatedCustomer(customerUserId);
		} catch (err) {
			mapOperatorWalletError(err);
		}
	}),

	reenable: adminProcedure
		.input(
			z.object({
				customerUserId: z.string().min(1),
				walletId: z.string().min(1),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			try {
				return await adminRecoveryService.reenableOperatorWallet(
					input.customerUserId,
					input.walletId,
					ctx.user.id,
				);
			} catch (err) {
				mapOperatorWalletError(err);
			}
		}),
});