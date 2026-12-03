export class OperatorWalletLifecycleError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "OperatorWalletLifecycleError";
	}
}

export class OperatorWalletProvisionError extends OperatorWalletLifecycleError {
	constructor(message: string) {
		super(message);
		this.name = "OperatorWalletProvisionError";
	}
}

export class OperatorWalletUnsupportedChainError extends OperatorWalletLifecycleError {
	readonly chainId: number;

	constructor(chainId: number) {
		super(`chainId ${chainId} is not allowed for operator wallets`);
		this.name = "OperatorWalletUnsupportedChainError";
		this.chainId = chainId;
	}
}

export class OperatorWalletChainMismatchError extends OperatorWalletLifecycleError {
	constructor(
		public readonly requestedChainId: number,
		public readonly walletChainId: number,
	) {
		super(
			`operator wallet chainId ${walletChainId} does not match requested chainId ${requestedChainId}`,
		);
		this.name = "OperatorWalletChainMismatchError";
	}
}

export class OperatorWalletDisabledRecoveryError extends OperatorWalletLifecycleError {
	constructor() {
		super(
			"operator wallet is disabled; re-enable requires an authorized administrative recovery operation",
		);
		this.name = "OperatorWalletDisabledRecoveryError";
	}
}

export class OperatorWalletCorruptedError extends OperatorWalletLifecycleError {
	constructor() {
		super(
			"operator wallet key material is unavailable or corrupted; will not provision a replacement wallet",
		);
		this.name = "OperatorWalletCorruptedError";
	}
}

export class OperatorWalletAddressMismatchError extends OperatorWalletLifecycleError {
	constructor() {
		super(
			"stored operator wallet address does not match decrypted key material",
		);
		this.name = "OperatorWalletAddressMismatchError";
	}
}

export class OperatorWalletEncryptionConfigError extends OperatorWalletLifecycleError {
	constructor(message: string) {
		super(message);
		this.name = "OperatorWalletEncryptionConfigError";
	}
}

export class OperatorWalletNotFoundError extends OperatorWalletLifecycleError {
	constructor() {
		super("no active operator wallet for customer");
		this.name = "OperatorWalletNotFoundError";
	}
}

export class OperatorWalletTransferError extends OperatorWalletLifecycleError {
	constructor(message: string) {
		super(message);
		this.name = "OperatorWalletTransferError";
	}
}