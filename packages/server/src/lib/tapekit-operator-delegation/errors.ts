export class TapekitOperatorDelegationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "TapekitOperatorDelegationError";
	}
}

export class TapekitOperatorDelegationUnauthorizedError extends TapekitOperatorDelegationError {
	constructor(message: string) {
		super(message);
		this.name = "TapekitOperatorDelegationUnauthorizedError";
	}
}

export class TapekitOperatorDelegationOnChainError extends TapekitOperatorDelegationError {
	constructor(message: string) {
		super(message);
		this.name = "TapekitOperatorDelegationOnChainError";
	}
}