import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { getAddress, type Hash, type Hex } from "viem";
import {
	resolveTapekitOperatorTtlDefaultSeconds,
	resolveTapekitOperatorTtlMaxSeconds,
	TAPEKIT_OPERATOR_PERMISSIONS_UX,
} from "../../constants/tapekit-operator-delegation";
import { db } from "../../db";
import type * as schema from "../../db/schema";
import {
	deployments,
	type DewebPublishSnapshot,
} from "../../db/schema/deployment";
import {
	OPERATOR_DELEGATION_STATE_ACTIVE,
	OPERATOR_DELEGATION_STATE_EXPIRED,
	OPERATOR_DELEGATION_STATE_HOLDER_MISMATCH,
	OPERATOR_DELEGATION_STATE_OPERATOR_MISMATCH,
	OPERATOR_DELEGATION_STATE_REVOKED,
	operatorContainerDelegations,
	type OperatorDelegationObservedState,
} from "../../db/schema/operator-container-delegation";
import { OPERATOR_WALLET_STATUS_ACTIVE } from "../../constants/operator-wallet";
import { resolveCustomerUserIdForApplication } from "../operator-wallet/customer-resolution";
import { OperatorWalletManager } from "../operator-wallet/manager";
import { createTapekitPublicClient } from "./chain-client";
import {
	TapekitOperatorDelegationOnChainError,
	TapekitOperatorDelegationUnauthorizedError,
} from "./errors";
import {
	encodeRevokeOperatorCalldata,
	encodeSetOperatorCalldata,
	fetchLatestOperatorSetOnChain,
	isOperatorActiveOnChain,
	parseOperatorSetFromTransaction,
	readNftHolder,
} from "./on-chain";

export type OperatorDelegationScope = {
	applicationId: string;
	chainId: number;
	container: Hex;
	processor: Hex;
	tokenId: string;
	siteRegistry: Hex;
	operatorAddress: Hex;
	suggestedTtlSeconds: number;
	maxTtlSeconds: number;
	permissions: typeof TAPEKIT_OPERATOR_PERMISSIONS_UX;
	dewebPublish: DewebPublishSnapshot | null;
	record: OperatorDelegationRecord | null;
};

export type OperatorDelegationRecord = {
	id: string;
	observedState: OperatorDelegationObservedState;
	expiresAt: string | null;
	grantTxHash: string | null;
	revokeTxHash: string | null;
	holderAddress: Hex;
	operatorAddress: Hex;
	containerAddress: Hex;
	lastReconciledAt: string | null;
};

export type GrantTransactionTemplate = {
	chainId: number;
	to: Hex;
	data: Hex;
	value: "0x0";
	ttlSeconds: number;
};

export type TapekitOperatorDelegationServiceDeps = {
	database?: PostgresJsDatabase<typeof schema>;
	manager?: OperatorWalletManager;
};

function rowToRecord(
	row: typeof operatorContainerDelegations.$inferSelect,
): OperatorDelegationRecord {
	return {
		id: row.id,
		observedState: row.observedState as OperatorDelegationObservedState,
		expiresAt: row.expiresAt?.toISOString() ?? null,
		grantTxHash: row.grantTxHash,
		revokeTxHash: row.revokeTxHash,
		holderAddress: getAddress(row.holderAddress),
		operatorAddress: getAddress(row.operatorAddress),
		containerAddress: getAddress(row.containerAddress),
		lastReconciledAt: row.lastReconciledAt?.toISOString() ?? null,
	};
}

async function findLatestDewebPublishForApplication(
	database: PostgresJsDatabase<typeof schema>,
	applicationId: string,
): Promise<DewebPublishSnapshot | null> {
	const row = await database.query.deployments.findFirst({
		where: and(
			eq(deployments.applicationId, applicationId),
			eq(deployments.status, "done"),
			isNotNull(deployments.dewebPublish),
		),
		orderBy: desc(deployments.finishedAt),
	});
	return row?.dewebPublish ?? null;
}

export class TapekitOperatorDelegationService {
	private readonly database: PostgresJsDatabase<typeof schema>;
	private readonly manager: OperatorWalletManager;

	constructor(deps: TapekitOperatorDelegationServiceDeps = {}) {
		this.database = deps.database ?? db;
		this.manager = deps.manager ?? new OperatorWalletManager({ database: this.database });
	}

	private async loadOperatorForCustomer(
		customerUserId: string,
		chainId: number,
	): Promise<Hex> {
		const meta = await this.manager.getOperatorWalletPublicMetadata(customerUserId);
		if (!meta || meta.status !== OPERATOR_WALLET_STATUS_ACTIVE) {
			throw new TapekitOperatorDelegationUnauthorizedError(
				"provision an operator wallet before authorizing TapeKit access",
			);
		}
		if (meta.chainId !== chainId) {
			throw new TapekitOperatorDelegationUnauthorizedError(
				"operator wallet chain does not match DeWEB deployment chain",
			);
		}
		return getAddress(meta.operatorAddress);
	}

	async getScopeForApplication(params: {
		applicationId: string;
		authenticatedUserId: string;
	}): Promise<OperatorDelegationScope> {
		const customerUserId = await resolveCustomerUserIdForApplication(
			params.applicationId,
			this.database,
		);
		if (customerUserId !== params.authenticatedUserId) {
			throw new TapekitOperatorDelegationUnauthorizedError(
				"only the organization owner may manage TapeKit operator delegation",
			);
		}

		const deweb = await findLatestDewebPublishForApplication(
			this.database,
			params.applicationId,
		);
		if (!deweb?.container) {
			throw new TapekitOperatorDelegationUnauthorizedError(
				"no DeWEB container found for this application; deploy first",
			);
		}

		const operatorAddress = await this.loadOperatorForCustomer(
			customerUserId,
			deweb.chainId,
		);

		const existing = await this.database
			.select()
			.from(operatorContainerDelegations)
			.where(eq(operatorContainerDelegations.applicationId, params.applicationId))
			.limit(1);

		return {
			applicationId: params.applicationId,
			chainId: deweb.chainId,
			container: getAddress(deweb.container),
			processor: getAddress(deweb.processor),
			tokenId: deweb.tokenId,
			siteRegistry: getAddress(deweb.siteRegistry),
			operatorAddress,
			suggestedTtlSeconds: resolveTapekitOperatorTtlDefaultSeconds(),
			maxTtlSeconds: resolveTapekitOperatorTtlMaxSeconds(),
			permissions: TAPEKIT_OPERATOR_PERMISSIONS_UX,
			dewebPublish: deweb,
			record: existing[0] ? rowToRecord(existing[0]) : null,
		};
	}

	buildGrantTransaction(params: {
		scope: OperatorDelegationScope;
		ttlSeconds: number;
		holderAddress: Hex;
	}): GrantTransactionTemplate {
		const max = params.scope.maxTtlSeconds;
		if (
			!Number.isInteger(params.ttlSeconds) ||
			params.ttlSeconds <= 0 ||
			params.ttlSeconds > max
		) {
			throw new TapekitOperatorDelegationUnauthorizedError(
				`TTL must be between 1 and ${max} seconds`,
			);
		}
		const data = encodeSetOperatorCalldata({
			container: params.scope.container,
			operator: params.scope.operatorAddress,
			ttlSeconds: BigInt(params.ttlSeconds),
		});
		return {
			chainId: params.scope.chainId,
			to: params.scope.siteRegistry,
			data,
			value: "0x0",
			ttlSeconds: params.ttlSeconds,
		};
	}

	buildRevokeTransaction(scope: OperatorDelegationScope): GrantTransactionTemplate {
		const data = encodeRevokeOperatorCalldata({ container: scope.container });
		return {
			chainId: scope.chainId,
			to: scope.siteRegistry,
			data,
			value: "0x0",
			ttlSeconds: 0,
		};
	}

	async confirmGrantTransaction(params: {
		applicationId: string;
		authenticatedUserId: string;
		holderAddress: Hex;
		grantTxHash: Hash;
		ttlSeconds: number;
	}): Promise<OperatorDelegationRecord> {
		const scope = await this.getScopeForApplication({
			applicationId: params.applicationId,
			authenticatedUserId: params.authenticatedUserId,
		});
		const holder = getAddress(params.holderAddress);
		const customerUserId = await resolveCustomerUserIdForApplication(
			params.applicationId,
			this.database,
		);

		const client = createTapekitPublicClient(scope.chainId);
		const onChainHolder = await readNftHolder({
			client,
			processor: scope.processor,
			tokenId: BigInt(scope.tokenId),
		});
		if (onChainHolder.toLowerCase() !== holder.toLowerCase()) {
			throw new TapekitOperatorDelegationOnChainError(
				"connected wallet is not the current NFT holder for this circuit",
			);
		}

		const tx = await client.getTransaction({ hash: params.grantTxHash });
		if (tx.from.toLowerCase() !== holder.toLowerCase()) {
			throw new TapekitOperatorDelegationOnChainError(
				"grant transaction must be sent from the NFT holder wallet",
			);
		}

		const parsed = await parseOperatorSetFromTransaction({
			client,
			txHash: params.grantTxHash,
			siteRegistry: scope.siteRegistry,
		});
		if (!parsed) {
			throw new TapekitOperatorDelegationOnChainError(
				"grant transaction did not emit OperatorSet on SiteRegistry",
			);
		}
		if (parsed.container.toLowerCase() !== scope.container.toLowerCase()) {
			throw new TapekitOperatorDelegationOnChainError("wrong container in OperatorSet");
		}
		if (parsed.operator.toLowerCase() !== scope.operatorAddress.toLowerCase()) {
			throw new TapekitOperatorDelegationOnChainError(
				"OperatorSet operator does not match your Tapehost operator wallet",
			);
		}

		const maxTtl = scope.maxTtlSeconds;
		const now = Math.floor(Date.now() / 1000);
		const grantedDuration = parsed.until - now;
		if (grantedDuration <= 0 || grantedDuration > maxTtl + 120) {
			throw new TapekitOperatorDelegationOnChainError(
				"operator TTL exceeds product maximum or is already expired",
			);
		}

		const expiresAt = new Date(parsed.until * 1000);
		const observedState = OPERATOR_DELEGATION_STATE_ACTIVE;

		const existing = await this.database
			.select()
			.from(operatorContainerDelegations)
			.where(eq(operatorContainerDelegations.applicationId, params.applicationId))
			.limit(1);

		if (existing[0]) {
			const [updated] = await this.database
				.update(operatorContainerDelegations)
				.set({
					customerUserId,
					nftTokenId: scope.tokenId,
					processorAddress: scope.processor,
					containerAddress: scope.container,
					operatorAddress: scope.operatorAddress,
					chainId: scope.chainId,
					siteRegistryAddress: scope.siteRegistry,
					holderAddress: holder,
					grantTxHash: params.grantTxHash,
					revokeTxHash: null,
					expiresAt,
					observedState,
					lastReconciledAt: new Date(),
					updatedAt: new Date(),
				})
				.where(eq(operatorContainerDelegations.id, existing[0].id))
				.returning();
			return rowToRecord(updated);
		}

		const [inserted] = await this.database
			.insert(operatorContainerDelegations)
			.values({
				customerUserId,
				applicationId: params.applicationId,
				nftTokenId: scope.tokenId,
				processorAddress: scope.processor,
				containerAddress: scope.container,
				operatorAddress: scope.operatorAddress,
				chainId: scope.chainId,
				siteRegistryAddress: scope.siteRegistry,
				holderAddress: holder,
				grantTxHash: params.grantTxHash,
				revokeTxHash: null,
				expiresAt,
				observedState,
				lastReconciledAt: new Date(),
			})
			.returning();
		return rowToRecord(inserted);
	}

	async confirmRevokeTransaction(params: {
		applicationId: string;
		authenticatedUserId: string;
		holderAddress: Hex;
		revokeTxHash: Hash;
	}): Promise<OperatorDelegationRecord> {
		const scope = await this.getScopeForApplication({
			applicationId: params.applicationId,
			authenticatedUserId: params.authenticatedUserId,
		});
		const holder = getAddress(params.holderAddress);

		const client = createTapekitPublicClient(scope.chainId);
		const tx = await client.getTransaction({ hash: params.revokeTxHash });
		if (tx.from.toLowerCase() !== holder.toLowerCase()) {
			throw new TapekitOperatorDelegationOnChainError(
				"revoke transaction must be sent from the NFT holder wallet",
			);
		}

		const parsed = await parseOperatorSetFromTransaction({
			client,
			txHash: params.revokeTxHash,
			siteRegistry: scope.siteRegistry,
		});
		if (!parsed) {
			throw new TapekitOperatorDelegationOnChainError(
				"revoke transaction did not emit OperatorSet on SiteRegistry",
			);
		}

		const rows = await this.database
			.select()
			.from(operatorContainerDelegations)
			.where(eq(operatorContainerDelegations.applicationId, params.applicationId))
			.limit(1);
		const row = rows[0];
		if (!row) {
			throw new TapekitOperatorDelegationUnauthorizedError(
				"no delegation record for this application",
			);
		}

		const [updated] = await this.database
			.update(operatorContainerDelegations)
			.set({
				revokeTxHash: params.revokeTxHash,
				observedState: OPERATOR_DELEGATION_STATE_REVOKED,
				expiresAt: new Date(0),
				lastReconciledAt: new Date(),
				updatedAt: new Date(),
			})
			.where(eq(operatorContainerDelegations.id, row.id))
			.returning();

		return rowToRecord(updated);
	}

	async reconcileForApplication(applicationId: string): Promise<OperatorDelegationRecord | null> {
		const rows = await this.database
			.select()
			.from(operatorContainerDelegations)
			.where(eq(operatorContainerDelegations.applicationId, applicationId))
			.limit(1);
		const row = rows[0];
		if (!row) {
			return null;
		}

		const client = createTapekitPublicClient(row.chainId);
		const now = Math.floor(Date.now() / 1000);
		let observedState: OperatorDelegationObservedState = row.observedState as OperatorDelegationObservedState;
		let expiresAt = row.expiresAt;

		const holder = await readNftHolder({
			client,
			processor: getAddress(row.processorAddress),
			tokenId: BigInt(row.nftTokenId),
		});
		if (holder.toLowerCase() !== row.holderAddress.toLowerCase()) {
			observedState = OPERATOR_DELEGATION_STATE_HOLDER_MISMATCH;
		} else {
			const latest = await fetchLatestOperatorSetOnChain({
				client,
				siteRegistry: getAddress(row.siteRegistryAddress),
				container: getAddress(row.containerAddress),
			});
			if (!latest) {
				observedState = OPERATOR_DELEGATION_STATE_REVOKED;
			} else if (
				latest.operator.toLowerCase() !== row.operatorAddress.toLowerCase()
			) {
				observedState = OPERATOR_DELEGATION_STATE_OPERATOR_MISMATCH;
			} else if (
				isOperatorActiveOnChain({
					parsed: latest,
					expectedOperator: getAddress(row.operatorAddress),
					nowSeconds: now,
				})
			) {
				observedState = OPERATOR_DELEGATION_STATE_ACTIVE;
				expiresAt = new Date(latest.until * 1000);
			} else {
				observedState = OPERATOR_DELEGATION_STATE_EXPIRED;
			}
		}

		const [updated] = await this.database
			.update(operatorContainerDelegations)
			.set({
				observedState,
				expiresAt,
				lastReconciledAt: new Date(),
				updatedAt: new Date(),
			})
			.where(eq(operatorContainerDelegations.id, row.id))
			.returning();

		return rowToRecord(updated);
	}

	async getRecordForApplication(
		applicationId: string,
	): Promise<OperatorDelegationRecord | null> {
		const rows = await this.database
			.select()
			.from(operatorContainerDelegations)
			.where(eq(operatorContainerDelegations.applicationId, applicationId))
			.limit(1);
		return rows[0] ? rowToRecord(rows[0]) : null;
	}
}