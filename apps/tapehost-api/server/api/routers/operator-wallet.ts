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
} from "@tapehost/server/lib/operator-wallet/errors";
import { resolveAuthenticatedOperatorBalanceSnapshot } from "@tapehost/server/lib/operator-wallet/balance-snapshot";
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

export const operatorWalletRouter = createTRPCRouter({
	get: protectedProcedure.query(async ({ ctx }) => {
		try {
			return await customerService.getForAuthenticatedCustomer(ctx.user.id);
		} catch (err) {
			mapOperatorWalletError(err);
		}
	}),

	ensureReady: protectedProcedure.mutation(async ({ ctx }) => {
		try {
			const wallet = await customerService.ensureForAuthenticatedCustomer(
				ctx.user.id,
			);
			return {
				wallet,
				supportReference: operatorWalletSupportReference(ctx.user.id),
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
			return await resolveAuthenticatedOperatorBalanceSnapshot(
				ctx.user.id,
				customerService,
			);
		} catch (err) {
			mapOperatorWalletError(err);
		}
	}),

	balances: protectedProcedure.query(async ({ ctx }) => {
		try {
			const wallet = await customerService.getForAuthenticatedCustomer(
				ctx.user.id,
			);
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
			await customerService.disableForAuthenticatedCustomer(ctx.user.id);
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