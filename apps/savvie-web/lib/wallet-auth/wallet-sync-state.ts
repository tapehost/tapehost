import { walletsMatch } from "@/lib/wallet-auth/wallet-login-state";

/** Mirrors PaidAid `HeaderWalletSyncState` for EVM + Savvie session. */
export type WalletSavvieSyncState =
	| "signed_out"
	| "session_only"
	| "wallet_only"
	| "aligned"
	| "mismatch";

export const resolveWalletSavvieSyncState = (input: {
	hasSession: boolean;
	sessionWalletAddress: string | null;
	connectedAddress: string | null;
	/** When false, avoid wallet_only/mismatch until `getSession` has settled (Wagmi hydrates faster). */
	sessionResolved?: boolean;
}): WalletSavvieSyncState => {
	const connected = input.connectedAddress?.trim() || null;
	const sessionResolved = input.sessionResolved !== false;

	if (!sessionResolved) {
		if (!input.hasSession && !connected) {
			return "signed_out";
		}
		if (input.hasSession && !connected) {
			return "session_only";
		}
		if (connected) {
			return "session_only";
		}
		return input.hasSession ? "session_only" : "signed_out";
	}

	if (!input.hasSession && !connected) {
		return "signed_out";
	}
	if (input.hasSession && !connected) {
		return "session_only";
	}
	if (!input.hasSession && connected) {
		return "wallet_only";
	}
	if (
		input.sessionWalletAddress &&
		connected &&
		!walletsMatch(connected, input.sessionWalletAddress)
	) {
		return "mismatch";
	}
	return "aligned";
};

/** Session cookie is enough to read profile; block only when a different wallet is connected. */
export const canFetchSavvieUserData = (
	syncState: WalletSavvieSyncState,
): boolean => syncState === "aligned" || syncState === "session_only";

/** Flush cached user/org data when the browser wallet could belong to another account. */
export const shouldFlushSavvieClientOnSyncState = (
	syncState: WalletSavvieSyncState,
): boolean =>
	syncState === "signed_out" ||
	syncState === "wallet_only" ||
	syncState === "mismatch";