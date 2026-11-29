import { and, desc, eq, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { privateKeyToAccount } from "viem/accounts";
import type { Hex } from "viem";
import {
	isOperatorWalletChainAllowed,
	operatorWalletAcceptsSigningChainId,
	OPERATOR_WALLET_FORMAT_VERSION,
	OPERATOR_WALLET_LIFECYCLE_DISABLED,
	OPERATOR_WALLET_LIFECYCLE_PROVISION_RETURNED,
	OPERATOR_WALLET_LIFECYCLE_PROVISIONED,
	OPERATOR_WALLET_LIFECYCLE_REENABLED,
	OPERATOR_WALLET_STATUS_ACTIVE,
	OPERATOR_WALLET_STATUS_DISABLED,
} from "../../constants/operator-wallet";
import { db } from "../../db";
import * as schema from "../../db/schema";
import { operatorWallets } from "../../db/schema/operator-wallet";
import { buildOperatorKeyEncryptionContext } from "./encryption-context";
import {
	OperatorWalletAddressMismatchError,
	OperatorWalletCorruptedError,
	OperatorWalletDisabledRecoveryError,
	OperatorWalletChainMismatchError,
	OperatorWalletLifecycleError,
	OperatorWalletNotFoundError,
	OperatorWalletProvisionError,
	OperatorWalletUnsupportedChainError,
} from "./errors";
import { assertNoPrivateKeyInMessage, generateOperatorWalletKey } from "./generate";
import type { KeyEncryptionProvider } from "./key-encryption-provider";
import { OperatorKeyEncryptionError } from "./key-encryption-provider";
import { recordOperatorWalletLifecycleEvent } from "./lifecycle-events";
import { LocalAes256GcmKeyEncryptionProvider } from "./local-aes-gcm-provider";
import { OperatorWalletMasterKeyError } from "./master-key";
import { toOperatorWalletPublicMetadata, type OperatorWalletPublicMetadata } from "./public-metadata";

export type OperatorWalletManagerDeps = {
	database?: PostgresJsDatabase<typeof schema>;
	encryption?: KeyEncryptionProvider;
};

type OperatorWalletRow = typeof operatorWallets.$inferSelect;

function assertEncryptionAvailable(encryption: KeyEncryptionProvider): void {
	try {
		if (encryption instanceof LocalAes256GcmKeyEncryptionProvider) {
			encryption.resolvedEncryptionKeyId();
		}
	} catch (err) {
		if (err instanceof OperatorWalletMasterKeyError) {
			throw new OperatorWalletProvisionError(err.message);
		}
		throw err;
	}
}

export class OperatorWalletManager {
	private readonly database: PostgresJsDatabase<typeof schema>;
	private readonly encryption: KeyEncryptionProvider;

	constructor(deps: OperatorWalletManagerDeps = {}) {
		this.database = deps.database ?? db;
		this.encryption =
			deps.encryption ?? LocalAes256GcmKeyEncryptionProvider.fromEnvironment();
	}

	async hasActiveOperatorWallet(customerUserId: string): Promise<boolean> {
		const rows = await this.database
			.select({ id: operatorWallets.id })
			.from(operatorWallets)
			.where(
				and(
					eq(operatorWallets.customerUserId, customerUserId),
					eq(operatorWallets.status, OPERATOR_WALLET_STATUS_ACTIVE),
				),
			)
			.limit(1);
		return rows.length > 0;
	}

	async getOperatorWalletPublicMetadata(
		customerUserId: string,
	): Promise<OperatorWalletPublicMetadata | null> {
		const rows = await this.database
			.select()
			.from(operatorWallets)
			.where(
				and(
					eq(operatorWallets.customerUserId, customerUserId),
					eq(operatorWallets.status, OPERATOR_WALLET_STATUS_ACTIVE),
				),
			)
			.limit(1);
		const row = rows[0];
		if (!row) {
			return null;
		}
		this.verifyStoredWalletKey(row);
		return toOperatorWalletPublicMetadata(row);
	}

	async provisionOperatorWallet(
		customerUserId: string,
		chainId: number,
		actorUserId?: string | null,
	): Promise<OperatorWalletPublicMetadata> {
		if (!Number.isInteger(chainId) || chainId <= 0) {
			throw new OperatorWalletProvisionError("chainId must be a positive integer");
		}
		if (!isOperatorWalletChainAllowed(chainId)) {
			throw new OperatorWalletUnsupportedChainError(chainId);
		}
		assertEncryptionAvailable(this.encryption);

		return this.database
			.transaction(async (tx) => {
				await tx.execute(
					sql`SELECT pg_advisory_xact_lock(hashtext(${`operator-wallet:${customerUserId}`}))`,
				);

				const existing = await tx
					.select()
					.from(operatorWallets)
					.where(
						and(
							eq(operatorWallets.customerUserId, customerUserId),
							eq(operatorWallets.status, OPERATOR_WALLET_STATUS_ACTIVE),
						),
					)
					.limit(1);

				if (existing[0]) {
					if (existing[0].chainId !== chainId) {
						throw new OperatorWalletChainMismatchError(
							chainId,
							existing[0].chainId,
						);
					}
					this.verifyStoredWalletKey(existing[0]);
					await recordOperatorWalletLifecycleEvent(tx, {
						operatorWalletId: existing[0].id,
						customerUserId,
						eventType: OPERATOR_WALLET_LIFECYCLE_PROVISION_RETURNED,
						actorUserId,
					});
					return toOperatorWalletPublicMetadata(existing[0]);
				}

				const disabledRows = await tx
					.select({ id: operatorWallets.id })
					.from(operatorWallets)
					.where(
						and(
							eq(operatorWallets.customerUserId, customerUserId),
							eq(operatorWallets.status, OPERATOR_WALLET_STATUS_DISABLED),
						),
					)
					.orderBy(desc(operatorWallets.updatedAt))
					.limit(1);

				if (disabledRows[0]) {
					throw new OperatorWalletDisabledRecoveryError();
				}

				const walletId = nanoid();
				const generated = generateOperatorWalletKey();
				const privateKeyHex = generated.privateKeyHex;
				try {
					const keyId =
						this.encryption instanceof LocalAes256GcmKeyEncryptionProvider
							? this.encryption.resolvedEncryptionKeyId()
							: null;

					const context = buildOperatorKeyEncryptionContext(
						customerUserId,
						walletId,
						chainId,
					);
					const plaintext = Buffer.from(privateKeyHex.replace(/^0x/, ""), "hex");
					const encryptedPrivateKey = this.encryption.encrypt(plaintext, context);

					const inserted = await tx
						.insert(operatorWallets)
						.values({
							id: walletId,
							customerUserId,
							operatorAddress: generated.address,
							encryptedPrivateKey,
							encryptionProvider: this.encryption.providerId,
							encryptionKeyId: keyId,
							encryptionFormatVersion: OPERATOR_WALLET_FORMAT_VERSION,
							chainId,
							status: OPERATOR_WALLET_STATUS_ACTIVE,
						})
						.returning();

					if (!inserted[0]) {
						throw new OperatorWalletProvisionError("failed to persist operator wallet");
					}

					await recordOperatorWalletLifecycleEvent(tx, {
						operatorWalletId: inserted[0].id,
						customerUserId,
						eventType: OPERATOR_WALLET_LIFECYCLE_PROVISIONED,
						actorUserId,
					});

					return toOperatorWalletPublicMetadata(inserted[0]);
				} catch (err) {
					const message = err instanceof Error ? err.message : String(err);
					assertNoPrivateKeyInMessage(message, privateKeyHex);
					throw err;
				}
			})
			.catch((err: unknown) => {
				if (err instanceof OperatorWalletLifecycleError) {
					throw err;
				}
				const message = err instanceof Error ? err.message : String(err);
				if (message.includes("operator_wallet_customer_user_id_active_uidx")) {
					throw new OperatorWalletProvisionError(
						"customer already has an active operator wallet",
					);
				}
				if (err instanceof OperatorKeyEncryptionError) {
					throw new OperatorWalletCorruptedError();
				}
				throw err;
			});
	}

	async disableOperatorWallet(
		customerUserId: string,
		actorUserId?: string | null,
	): Promise<void> {
		const updated = await this.database.transaction(async (tx) => {
			const rows = await tx
				.update(operatorWallets)
				.set({
					status: OPERATOR_WALLET_STATUS_DISABLED,
					updatedAt: new Date(),
				})
				.where(
					and(
						eq(operatorWallets.customerUserId, customerUserId),
						eq(operatorWallets.status, OPERATOR_WALLET_STATUS_ACTIVE),
					),
				)
				.returning({ id: operatorWallets.id });

			if (!rows[0]) {
				throw new OperatorWalletNotFoundError();
			}

			await recordOperatorWalletLifecycleEvent(tx, {
				operatorWalletId: rows[0].id,
				customerUserId,
				eventType: OPERATOR_WALLET_LIFECYCLE_DISABLED,
				actorUserId,
			});

			return rows[0];
		});

		if (!updated) {
			throw new OperatorWalletNotFoundError();
		}
	}

	async reenableOperatorWallet(
		customerUserId: string,
		walletId: string,
		actorUserId: string,
	): Promise<OperatorWalletPublicMetadata> {
		return this.database.transaction(async (tx) => {
			await tx.execute(
				sql`SELECT pg_advisory_xact_lock(hashtext(${`operator-wallet:${customerUserId}`}))`,
			);

			const active = await tx
				.select({ id: operatorWallets.id })
				.from(operatorWallets)
				.where(
					and(
						eq(operatorWallets.customerUserId, customerUserId),
						eq(operatorWallets.status, OPERATOR_WALLET_STATUS_ACTIVE),
					),
				)
				.limit(1);

			if (active[0]) {
				throw new OperatorWalletProvisionError(
					"customer already has an active operator wallet",
				);
			}

			const rows = await tx
				.select()
				.from(operatorWallets)
				.where(
					and(
						eq(operatorWallets.id, walletId),
						eq(operatorWallets.customerUserId, customerUserId),
						eq(operatorWallets.status, OPERATOR_WALLET_STATUS_DISABLED),
					),
				)
				.limit(1);

			const row = rows[0];
			if (!row) {
				throw new OperatorWalletNotFoundError();
			}

			this.verifyStoredWalletKey(row);

			const updated = await tx
				.update(operatorWallets)
				.set({
					status: OPERATOR_WALLET_STATUS_ACTIVE,
					updatedAt: new Date(),
				})
				.where(eq(operatorWallets.id, walletId))
				.returning();

			if (!updated[0]) {
				throw new OperatorWalletProvisionError("failed to re-enable operator wallet");
			}

			await recordOperatorWalletLifecycleEvent(tx, {
				operatorWalletId: walletId,
				customerUserId,
				eventType: OPERATOR_WALLET_LIFECYCLE_REENABLED,
				actorUserId,
			});

			return toOperatorWalletPublicMetadata(updated[0]);
		});
	}

	private decryptPrivateKeyForRow(row: OperatorWalletRow): Hex {
		const context = buildOperatorKeyEncryptionContext(
			row.customerUserId,
			row.id,
			row.chainId,
		);
		let plaintext: Uint8Array;
		try {
			plaintext = this.encryption.decrypt(row.encryptedPrivateKey, context);
		} catch (err) {
			if (
				err instanceof OperatorKeyEncryptionError ||
				err instanceof OperatorWalletMasterKeyError
			) {
				throw new OperatorWalletCorruptedError();
			}
			throw err;
		}
		if (plaintext.length !== 32) {
			throw new OperatorWalletCorruptedError();
		}
		const privateKeyHex = `0x${Buffer.from(plaintext).toString("hex")}` as Hex;
		const address = privateKeyToAccount(privateKeyHex).address;
		if (address.toLowerCase() !== row.operatorAddress.toLowerCase()) {
			throw new OperatorWalletAddressMismatchError();
		}
		return privateKeyHex;
	}

	private verifyStoredWalletKey(row: OperatorWalletRow): void {
		this.decryptPrivateKeyForRow(row);
	}

	/**
	 * Internal-only signing entry. Never expose through customer-facing tRPC.
	 * Node.js cannot guarantee secure memory erasure after use; avoid persisting key bytes.
	 */
	async signPublishingTransactionForWallet(
		customerUserId: string,
		walletId: string,
		tx: import("./legacy-transaction").OperatorPublishingTransactionRequest,
	): Promise<{ signedTransaction: Hex; signerAddress: Hex }> {
		const rows = await this.database
			.select()
			.from(operatorWallets)
			.where(
				and(
					eq(operatorWallets.id, walletId),
					eq(operatorWallets.customerUserId, customerUserId),
					eq(operatorWallets.status, OPERATOR_WALLET_STATUS_ACTIVE),
				),
			)
			.limit(1);

		const row = rows[0];
		if (!row) {
			throw new OperatorWalletNotFoundError();
		}
		if (!operatorWalletAcceptsSigningChainId(row.chainId, tx.chainId)) {
			throw new OperatorWalletChainMismatchError(tx.chainId, row.chainId);
		}

		const privateKeyHex = this.decryptPrivateKeyForRow(row);
		try {
			const account = privateKeyToAccount(privateKeyHex);
			const signedTransaction =
				tx.type === "eip1559"
					? await account.signTransaction({
							type: "eip1559",
							chainId: tx.chainId,
							nonce: tx.nonce,
							to: tx.to,
							data: tx.data,
							value: tx.value,
							gas: tx.gas,
							maxFeePerGas: tx.maxFeePerGas,
							maxPriorityFeePerGas: tx.maxPriorityFeePerGas,
						})
					: await account.signTransaction({
							type: "legacy",
							chainId: tx.chainId,
							nonce: tx.nonce,
							to: tx.to,
							data: tx.data,
							value: tx.value,
							gas: tx.gas,
							gasPrice: tx.gasPrice,
						});
			const { verifySignedPublishingTransaction } = await import(
				"./legacy-transaction"
			);
			await verifySignedPublishingTransaction(
				signedTransaction,
				row.operatorAddress as Hex,
			);
			return {
				signedTransaction,
				signerAddress: row.operatorAddress as Hex,
			};
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err);
			assertNoPrivateKeyInMessage(message, privateKeyHex);
			throw err;
		}
	}

	/** @deprecated Use signPublishingTransactionForWallet */
	async signLegacyTransactionForWallet(
		customerUserId: string,
		walletId: string,
		tx: import("./legacy-transaction").OperatorLegacyTransactionRequest,
	): Promise<{ signedTransaction: Hex; signerAddress: Hex }> {
		return this.signPublishingTransactionForWallet(customerUserId, walletId, tx);
	}
}