export const WALLET_EMAIL_DOMAIN = "wallet.savvie";

export const walletSyntheticEmail = (walletAddress: string): string =>
	`${walletAddress.toLowerCase()}@${WALLET_EMAIL_DOMAIN}`;

export const isWalletSyntheticEmail = (email: string): boolean =>
	email.toLowerCase().endsWith(`@${WALLET_EMAIL_DOMAIN}`);