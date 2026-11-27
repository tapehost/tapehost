import type { OperatorWalletManager } from "./manager";
import { OperatorWalletManager as DefaultOperatorWalletManager } from "./manager";
import {
	isOperatorWalletChainAllowed,
	resolveDefaultOperatorWalletChainId,
} from "../../constants/operator-wallet";
import { OperatorWalletUnsupportedChainError } from "./errors";
import type { OperatorWalletPublicMetadata } from "./public-metadata";
import { assertOperatorWalletResponseIsPublicSafe } from "./public-metadata";

export type OperatorWalletCustomerServiceDeps = {
	manager?: OperatorWalletManager;
};

/**
 * Customer-facing operator wallet lifecycle. All paths bind to the authenticated
 * Tapehost user ID — never a client-supplied customer identity.
 */
export class OperatorWalletCustomerService {
	private readonly manager: OperatorWalletManager;

	constructor(deps: OperatorWalletCustomerServiceDeps = {}) {
		this.manager = deps.manager ?? new DefaultOperatorWalletManager();
	}

	async getForAuthenticatedCustomer(
		authenticatedUserId: string,
	): Promise<OperatorWalletPublicMetadata | null> {
		const meta = await this.manager.getOperatorWalletPublicMetadata(
			authenticatedUserId,
		);
		assertOperatorWalletResponseIsPublicSafe(meta);
		return meta;
	}

	async ensureForAuthenticatedCustomer(
		authenticatedUserId: string,
		chainId: number = resolveDefaultOperatorWalletChainId(),
	): Promise<OperatorWalletPublicMetadata> {
		const existing = await this.getForAuthenticatedCustomer(authenticatedUserId);
		if (existing) {
			return existing;
		}
		return this.provisionForAuthenticatedCustomer(authenticatedUserId, chainId);
	}

	async provisionForAuthenticatedCustomer(
		authenticatedUserId: string,
		chainId: number = resolveDefaultOperatorWalletChainId(),
	): Promise<OperatorWalletPublicMetadata> {
		if (!isOperatorWalletChainAllowed(chainId)) {
			throw new OperatorWalletUnsupportedChainError(chainId);
		}
		const meta = await this.manager.provisionOperatorWallet(
			authenticatedUserId,
			chainId,
			authenticatedUserId,
		);
		assertOperatorWalletResponseIsPublicSafe(meta);
		return meta;
	}

	async disableForAuthenticatedCustomer(authenticatedUserId: string): Promise<void> {
		await this.manager.disableOperatorWallet(
			authenticatedUserId,
			authenticatedUserId,
		);
	}
}

export class OperatorWalletAdminRecoveryService {
	private readonly manager: OperatorWalletManager;

	constructor(deps: OperatorWalletCustomerServiceDeps = {}) {
		this.manager = deps.manager ?? new DefaultOperatorWalletManager();
	}

	async reenableOperatorWallet(
		customerUserId: string,
		walletId: string,
		adminUserId: string,
	): Promise<OperatorWalletPublicMetadata> {
		const meta = await this.manager.reenableOperatorWallet(
			customerUserId,
			walletId,
			adminUserId,
		);
		assertOperatorWalletResponseIsPublicSafe(meta);
		return meta;
	}
}