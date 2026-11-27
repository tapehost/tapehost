export type WalletLoginUiState =
	| "disconnected"
	| "connecting"
	| "unsupported_network"
	| "awaiting_signature"
	| "signing"
	| "verifying"
	| "authenticated"
	| "redirecting"
	| "signature_rejected"
	| "verification_failed"
	| "wallet_unavailable";

export const isSupportedAuthChain = (
	chainId: number | undefined,
	allowedChainIds: number[],
): boolean =>
	chainId !== undefined &&
	Number.isInteger(chainId) &&
	allowedChainIds.includes(chainId);

/** Wallet connection alone must not satisfy protected-route checks. */
export const isTapehostAuthenticated = (hasSession: boolean): boolean =>
	hasSession;

export const isUserRejectedSignError = (error: unknown): boolean => {
	if (!error || typeof error !== "object") return false;
	const record = error as { name?: string; code?: number; message?: string };
	if (record.name === "UserRejectedRequestError") return true;
	if (record.code === 4001) return true;
	const msg = record.message?.toLowerCase() ?? "";
	return (
		msg.includes("user rejected") ||
		msg.includes("user denied") ||
		msg.includes("rejected the request")
	);
};

export const shortenWalletAddress = (address: string): string =>
	address.length > 10
		? `${address.slice(0, 6)}…${address.slice(-4)}`
		: address;

export const normalizeWalletAddress = (address: string): string =>
	address.trim().toLowerCase();

export const walletsMatch = (
	a: string | null | undefined,
	b: string | null | undefined,
): boolean => {
	if (!a?.trim() || !b?.trim()) return false;
	return normalizeWalletAddress(a) === normalizeWalletAddress(b);
};