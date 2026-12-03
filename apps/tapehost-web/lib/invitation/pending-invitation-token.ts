const PENDING_INVITATION_TOKEN_KEY = "tapehost_pending_invitation_token";

export const savePendingInvitationToken = (token: string): void => {
	if (typeof sessionStorage === "undefined") return;
	const trimmed = token.trim();
	if (!trimmed) return;
	sessionStorage.setItem(PENDING_INVITATION_TOKEN_KEY, trimmed);
};

export const readPendingInvitationToken = (): string | null => {
	if (typeof sessionStorage === "undefined") return null;
	try {
		const value = sessionStorage.getItem(PENDING_INVITATION_TOKEN_KEY);
		return value?.trim() ? value.trim() : null;
	} catch {
		return null;
	}
};

export const clearPendingInvitationToken = (): void => {
	if (typeof sessionStorage === "undefined") return;
	sessionStorage.removeItem(PENDING_INVITATION_TOKEN_KEY);
};