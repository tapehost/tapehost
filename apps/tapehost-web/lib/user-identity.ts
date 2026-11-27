import { isWalletSyntheticEmail } from "@/lib/wallet-auth/synthetic-email";
import { shortenWalletAddress } from "@/lib/wallet-auth/wallet-login-state";

type UserIdentityFields = {
	firstName?: string | null;
	lastName?: string | null;
	email?: string | null;
	primaryWalletAddress?: string | null;
};

export const getUserDisplayName = (user?: UserIdentityFields | null): string => {
	if (!user) return "Account";
	const fullName = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
	if (fullName) return fullName;
	if (user.primaryWalletAddress) {
		return shortenWalletAddress(user.primaryWalletAddress);
	}
	if (user.email && !isWalletSyntheticEmail(user.email)) return user.email;
	return "Account";
};

/** Secondary label in nav — real email, otherwise shortened wallet (never synthetic email). */
export const getUserSecondaryLabel = (
	user?: UserIdentityFields | null,
): string | null => {
	if (!user) return null;
	if (user.email && !isWalletSyntheticEmail(user.email)) return user.email;
	if (user.primaryWalletAddress) {
		return shortenWalletAddress(user.primaryWalletAddress);
	}
	return null;
};

export const getPublicEmailForForm = (email?: string | null): string => {
	if (!email || isWalletSyntheticEmail(email)) return "";
	return email;
};