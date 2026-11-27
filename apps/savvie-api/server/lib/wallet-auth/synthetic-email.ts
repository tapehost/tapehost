export const WALLET_EMAIL_DOMAIN = "wallet.savvie";
export const GITHUB_EMAIL_DOMAIN = "github.savvie";

export const walletSyntheticEmail = (walletAddress: string): string =>
	`${walletAddress.toLowerCase()}@${WALLET_EMAIL_DOMAIN}`;

export const githubSyntheticEmail = (githubUserId: string | number): string =>
	`${String(githubUserId)}@${GITHUB_EMAIL_DOMAIN}`;

export const isWalletSyntheticEmail = (email: string): boolean =>
	email.toLowerCase().endsWith(`@${WALLET_EMAIL_DOMAIN}`);

export const isGithubSyntheticEmail = (email: string): boolean =>
	email.toLowerCase().endsWith(`@${GITHUB_EMAIL_DOMAIN}`);

export const isSyntheticAuthEmail = (email: string): boolean =>
	isWalletSyntheticEmail(email) || isGithubSyntheticEmail(email);