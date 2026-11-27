export class OperatorWalletSigningError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "OperatorWalletSigningError";
	}
}

export class OperatorWalletSigningUnauthorizedError extends OperatorWalletSigningError {
	constructor(message = "unauthorized signing request") {
		super(message);
		this.name = "OperatorWalletSigningUnauthorizedError";
	}
}

export class OperatorWalletSigningReplayError extends OperatorWalletSigningError {
	constructor() {
		super("signing authorization replayed or expired");
		this.name = "OperatorWalletSigningReplayError";
	}
}