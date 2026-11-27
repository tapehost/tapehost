import { and, eq } from "drizzle-orm";
import { db } from "../../db";
import { account, passkey, user } from "../../db/schema";
import { TAPEHOST_WALLET_SIWE_PROVIDER_ID } from "../../constants/wallet-auth";
import { normalizeWalletAddressLower } from "./addresses";

export const siweAccountId = (walletAddress: string, chainId: number) =>
	`${walletAddress}:${chainId}`;

export const parseSiweAccountId = (
	accountId: string,
): { walletAddress: string; chainId: number } | null => {
	const idx = accountId.lastIndexOf(":");
	if (idx <= 0) return null;
	const chainId = Number.parseInt(accountId.slice(idx + 1), 10);
	if (!Number.isInteger(chainId)) return null;
	return { walletAddress: accountId.slice(0, idx), chainId };
};

export const findUserIdBySiweAccount = async (
	walletAddress: string,
	chainId: number,
) => {
	const linked = await db.query.account.findFirst({
		where: and(
			eq(account.providerId, TAPEHOST_WALLET_SIWE_PROVIDER_ID),
			eq(account.accountId, siweAccountId(walletAddress, chainId)),
		),
		columns: { userId: true },
	});
	return linked?.userId ?? null;
};

export const summarizeWalletLinkAuth = async (userId: string) => {
	const accounts = await db.query.account.findMany({
		where: eq(account.userId, userId),
		columns: { id: true, providerId: true, password: true, accountId: true },
	});
	const passkeys = await db.query.passkey.findMany({
		where: eq(passkey.userId, userId),
		columns: { id: true },
	});

	const walletAccounts = accounts.filter(
		(row) => row.providerId === TAPEHOST_WALLET_SIWE_PROVIDER_ID,
	);

	let nonWalletMethods = passkeys.length;
	for (const row of accounts) {
		if (row.providerId === TAPEHOST_WALLET_SIWE_PROVIDER_ID) continue;
		if (row.providerId === "credential") {
			if (row.password) nonWalletMethods++;
			continue;
		}
		nonWalletMethods++;
	}

	return {
		walletAccounts,
		canUnlinkWallet: walletAccounts.length > 0 && nonWalletMethods > 0,
		nonWalletMethods,
	};
};

export const assertWalletLinkable = async (params: {
	userId: string;
	walletAddress: string;
	chainId: number;
}) => {
	const normalized = normalizeWalletAddressLower(params.walletAddress);
	const ownerId = await findUserIdBySiweAccount(
		params.walletAddress,
		params.chainId,
	);
	if (ownerId && ownerId !== params.userId) {
		throw new Error(
			"This wallet is already linked to another Tapehost account. Contact support if you need help recovering access.",
		);
	}

	const byPrimary = await db.query.user.findFirst({
		where: eq(user.primaryWalletAddress, normalized),
		columns: { id: true },
	});
	if (byPrimary && byPrimary.id !== params.userId) {
		throw new Error(
			"This wallet is already linked to another Tapehost account. Contact support if you need help recovering access.",
		);
	}

	const summary = await summarizeWalletLinkAuth(params.userId);
	for (const linked of summary.walletAccounts) {
		const parsed = parseSiweAccountId(linked.accountId);
		if (!parsed) continue;
		const same =
			parsed.chainId === params.chainId &&
			parsed.walletAddress.toLowerCase() === params.walletAddress.toLowerCase();
		if (same) {
			throw new Error("This wallet is already linked to your account");
		}
		throw new Error(
			"Your account already has a linked wallet. Unlink it before linking a different address.",
		);
	}

	const currentUser = await db.query.user.findFirst({
		where: eq(user.id, params.userId),
		columns: { primaryWalletAddress: true },
	});
	if (
		currentUser?.primaryWalletAddress &&
		currentUser.primaryWalletAddress !== normalized
	) {
		throw new Error(
			"Your account already has a primary wallet. Unlink it before linking a new address.",
		);
	}
};