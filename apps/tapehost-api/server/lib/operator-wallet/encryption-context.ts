import {
	OPERATOR_WALLET_ENCRYPTION_PURPOSE,
} from "../../constants/operator-wallet";

export type OperatorKeyEncryptionContext = {
	application: "Tapehost";
	environment: string;
	customerUserId: string;
	operatorWalletId: string;
	chainId: number;
	purpose: typeof OPERATOR_WALLET_ENCRYPTION_PURPOSE;
};

export function resolveOperatorWalletEnvironment(): string {
	const explicit = process.env.TAPEHOST_OPERATOR_WALLET_ENV?.trim();
	if (explicit) {
		return explicit;
	}
	return process.env.NODE_ENV?.trim() || "development";
}

export function buildOperatorKeyEncryptionContext(
	customerUserId: string,
	operatorWalletId: string,
	chainId: number,
): OperatorKeyEncryptionContext {
	return {
		application: "Tapehost",
		environment: resolveOperatorWalletEnvironment(),
		customerUserId,
		operatorWalletId,
		chainId,
		purpose: OPERATOR_WALLET_ENCRYPTION_PURPOSE,
	};
}

/** Canonical AAD string — field order fixed; must match exactly on decrypt. */
export function serializeOperatorKeyEncryptionContext(
	ctx: OperatorKeyEncryptionContext,
): string {
	return [
		"v1",
		ctx.application,
		ctx.environment,
		ctx.customerUserId,
		ctx.operatorWalletId,
		String(ctx.chainId),
		ctx.purpose,
	].join("\x1f");
}