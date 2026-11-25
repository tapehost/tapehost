import { isWalletSyntheticEmail } from "./synthetic-email";

/** Inbox-deliverable contact email (excludes wallet.savvie synthetic placeholders). */
export const isDeliverableUserEmail = (
	email: string | null | undefined,
): boolean => {
	if (!email?.trim()) return false;
	return !isWalletSyntheticEmail(email.trim());
};

export type AuditIdentityFields = {
	email: string;
	primaryWalletAddress?: string | null;
};

/**
 * Value stored in audit_log.user_email when the actor has no real contact email.
 * Uses lowercase wallet address; never stores signatures or secrets.
 */
export const auditUserEmailLabel = (user: AuditIdentityFields): string => {
	if (isDeliverableUserEmail(user.email)) {
		return user.email.trim().toLowerCase();
	}
	const wallet = user.primaryWalletAddress?.trim();
	if (wallet) return wallet.toLowerCase();
	return user.email.trim().toLowerCase();
};