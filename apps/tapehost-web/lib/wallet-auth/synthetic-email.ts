export const WALLET_EMAIL_DOMAIN = "wallet.tapehost";

export const isWalletSyntheticEmail = (
	email: string | null | undefined,
): boolean => {
	if (!email?.trim()) return false;
	return email.trim().toLowerCase().endsWith(`@${WALLET_EMAIL_DOMAIN}`);
};