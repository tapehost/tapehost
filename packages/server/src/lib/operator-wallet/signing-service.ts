import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { Hex } from "viem";
import {
	isOperatorWalletChainAllowed,
	OPERATOR_WALLET_LIFECYCLE_TRANSACTION_SIGNED,
	OPERATOR_WALLET_STATUS_ACTIVE,
	OPERATOR_WALLET_STATUS_DISABLED,
} from "../../constants/operator-wallet";
import { db } from "../../db";
import * as schema from "../../db/schema";
import { operatorSigningReceipts } from "../../db/schema/operator-signing-receipt";
import { operatorWallets } from "../../db/schema/operator-wallet";
import { resolveCustomerUserIdForApplication } from "./customer-resolution";
import {
	OperatorWalletNotFoundError,
	OperatorWalletUnsupportedChainError,
} from "./errors";
import {
	assertDestinationAllowedForOperation,
	parseOperatorPublishingTransaction,
	type OperatorPublishingTransactionInput,
	publishingTransactionDestination,
} from "./legacy-transaction";
import { recordOperatorWalletLifecycleEvent } from "./lifecycle-events";
import type { OperatorWalletManager } from "./manager";
import { OperatorWalletManager as DefaultOperatorWalletManager } from "./manager";
import { assertActivePublishingJobAuthorization } from "./publishing-job-auth";
import { assertOperatorPublishingAuthorized } from "../operator-publishing/publishing-authorization";
import {
	assertDewebTestnetBindTransaction,
	type DewebTestnetBindIntent,
} from "./bind-transaction";
import {
	assertOperatorSigningOperationAllowed,
	parseOperatorSigningAllowedDestinations,
} from "./signing-operations";
import {
	OperatorWalletSigningError,
	OperatorWalletSigningReplayError,
	OperatorWalletSigningUnauthorizedError,
} from "./signing-errors";

export type OperatorSigningRequest = {
	queueId: string;
	deploymentId: string;
	applicationId: string;
	operatorWalletId: string;
	chainId: number;
	operationType: string;
	transaction: OperatorPublishingTransactionInput;
	bindIntent?: DewebTestnetBindIntent;
};

export type OperatorSigningResult = {
	signedTransaction: Hex;
	signerAddress: Hex;
};

export type OperatorWalletSigningServiceDeps = {
	database?: PostgresJsDatabase<typeof schema>;
	manager?: OperatorWalletManager;
	allowedDestinations?: ReadonlySet<string>;
};

function signingRequestDigest(request: OperatorSigningRequest): string {
	const canonical = {
		queueId: request.queueId,
		deploymentId: request.deploymentId,
		applicationId: request.applicationId,
		operatorWalletId: request.operatorWalletId,
		chainId: request.chainId,
		operationType: request.operationType,
		transaction: request.transaction,
	};
	return createHash("sha256")
		.update(JSON.stringify(canonical))
		.digest("hex");
}

export class OperatorWalletSigningService {
	private readonly database: PostgresJsDatabase<typeof schema>;
	private readonly managerOverride?: OperatorWalletManager;
	private defaultManager?: OperatorWalletManager;
	private readonly allowedDestinations: ReadonlySet<string>;

	constructor(deps: OperatorWalletSigningServiceDeps = {}) {
		this.database = deps.database ?? db;
		this.managerOverride = deps.manager;
		this.allowedDestinations =
			deps.allowedDestinations ?? parseOperatorSigningAllowedDestinations();
	}

	private manager(): OperatorWalletManager {
		if (this.managerOverride) {
			return this.managerOverride;
		}
		if (!this.defaultManager) {
			this.defaultManager = new DefaultOperatorWalletManager({
				database: this.database,
			});
		}
		return this.defaultManager;
	}

	async signAuthorizedPublishingTransaction(
		request: OperatorSigningRequest,
	): Promise<OperatorSigningResult> {
		if (!isOperatorWalletChainAllowed(request.chainId)) {
			throw new OperatorWalletUnsupportedChainError(request.chainId);
		}
		assertOperatorSigningOperationAllowed(request.operationType);

		await assertActivePublishingJobAuthorization(this.database, {
			queueId: request.queueId,
			deploymentId: request.deploymentId,
			applicationId: request.applicationId,
		});

		const trustedCustomerUserId = await resolveCustomerUserIdForApplication(
			request.applicationId,
			this.database,
		);

		const walletRows = await this.database
			.select()
			.from(operatorWallets)
			.where(eq(operatorWallets.id, request.operatorWalletId))
			.limit(1);

		const wallet = walletRows[0];
		if (!wallet) {
			throw new OperatorWalletNotFoundError();
		}
		if (wallet.customerUserId !== trustedCustomerUserId) {
			throw new OperatorWalletSigningUnauthorizedError(
				"operator wallet does not belong to publishing customer",
			);
		}
		if (wallet.status === OPERATOR_WALLET_STATUS_DISABLED) {
			throw new OperatorWalletSigningUnauthorizedError("operator wallet is disabled");
		}
		if (wallet.status !== OPERATOR_WALLET_STATUS_ACTIVE) {
			throw new OperatorWalletSigningUnauthorizedError("operator wallet is not active");
		}

		await assertOperatorPublishingAuthorized({
			database: this.database,
			applicationId: request.applicationId,
			operatorAddress: wallet.operatorAddress as Hex,
			customerUserId: trustedCustomerUserId,
		});

		const parsedTx = parseOperatorPublishingTransaction(
			request.transaction,
			request.chainId,
		);
		assertDestinationAllowedForOperation(
			request.operationType,
			publishingTransactionDestination(parsedTx),
			this.allowedDestinations,
		);
		assertDewebTestnetBindTransaction({
			operationType: request.operationType,
			transaction: parsedTx,
			bindIntent: request.bindIntent,
			allowedDestinations: this.allowedDestinations,
			signerAddress: wallet.operatorAddress as Hex,
		});

		const digest = signingRequestDigest(request);

		const existing = await this.database
			.select()
			.from(operatorSigningReceipts)
			.where(eq(operatorSigningReceipts.requestDigest, digest))
			.limit(1);

		if (existing[0]) {
			if (
				existing[0].queueId !== request.queueId ||
				existing[0].operatorWalletId !== request.operatorWalletId
			) {
				throw new OperatorWalletSigningReplayError();
			}
			return {
				signedTransaction: existing[0].signedTransaction as Hex,
				signerAddress: existing[0].signerAddress as Hex,
			};
		}

		let signed: OperatorSigningResult;
		try {
			signed = await this.manager().signPublishingTransactionForWallet(
				trustedCustomerUserId,
				request.operatorWalletId,
				parsedTx,
			);
		} catch (err) {
			if (err instanceof OperatorWalletNotFoundError) {
				throw new OperatorWalletSigningUnauthorizedError(err.message);
			}
			throw err;
		}

		await this.database.transaction(async (tx) => {
			try {
				await tx.insert(operatorSigningReceipts).values({
					queueId: request.queueId,
					deploymentId: request.deploymentId,
					requestDigest: digest,
					customerUserId: trustedCustomerUserId,
					operatorWalletId: request.operatorWalletId,
					operationType: request.operationType,
					signedTransaction: signed.signedTransaction,
					signerAddress: signed.signerAddress,
				});
			} catch (err) {
				const message = err instanceof Error ? err.message : String(err);
				if (message.includes("operator_signing_receipt_digest_uidx")) {
					throw new OperatorWalletSigningReplayError();
				}
				throw err;
			}

			await recordOperatorWalletLifecycleEvent(tx, {
				operatorWalletId: request.operatorWalletId,
				customerUserId: trustedCustomerUserId,
				eventType: OPERATOR_WALLET_LIFECYCLE_TRANSACTION_SIGNED,
				actorUserId: null,
				detail: JSON.stringify({
					queueId: request.queueId,
					deploymentId: request.deploymentId,
					operationType: request.operationType,
				}),
			});
		});

		assertSigningResponseSafe(signed);
		return signed;
	}
}

export function assertSigningResponseSafe(result: OperatorSigningResult): void {
	const serialized = JSON.stringify(result);
	if (/0x[0-9a-fA-F]{64}/.test(serialized.replace(result.signedTransaction, ""))) {
		throw new OperatorWalletSigningError("refusing to return sensitive key material");
	}
	if (serialized.includes("tapehost:opkey:v")) {
		throw new OperatorWalletSigningError("refusing to return ciphertext");
	}
}

export function resolveOperatorSigningBearerToken(): string | null {
	const signing = process.env.TAPEHOST_OPERATOR_SIGNING_TOKEN?.trim();
	if (signing) {
		return signing;
	}
	return process.env.DEPLOYMENT_WORKER_TOKEN?.trim() ?? null;
}