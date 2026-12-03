/** Balance row is loaded and has non-zero OKB (fees are still taken from the same balance). */
export function isOperatorBalanceTransferable(snapshot: {
	status: string;
	balanceWei: string | null;
}): boolean {
	if (snapshot.status !== "ok" || snapshot.balanceWei == null) {
		return false;
	}
	try {
		return BigInt(snapshot.balanceWei) > 0n;
	} catch {
		return false;
	}
}

export function canUseLinkedWalletAsTransferRecipient(
	linkedAddress: string | null | undefined,
	operatorAddress: string,
): linkedAddress is string {
	if (!linkedAddress?.trim()) {
		return false;
	}
	return linkedAddress.toLowerCase() !== operatorAddress.toLowerCase();
}

/** Wallet SIWE is the only sign-in method (not email/password with a linked wallet). */
export function isWalletConnectSignInAccount(
	linkStatus:
		| {
				isLinked: boolean;
				otherAuthMethods: number;
		  }
		| null
		| undefined,
): boolean {
	if (!linkStatus?.isLinked) {
		return false;
	}
	return linkStatus.otherAuthMethods === 0;
}

/** Matches API `assertOperatorWalletMutationAllowed` in serverless org context. */
export function canManageOrgOperatorWallet(input: {
	isServerless: boolean;
	organizationOwnerId: string | null | undefined;
	currentUserId: string | null | undefined;
}): boolean {
	if (!input.isServerless) {
		return true;
	}
	if (!input.organizationOwnerId?.trim() || !input.currentUserId?.trim()) {
		return false;
	}
	return input.organizationOwnerId === input.currentUserId;
}