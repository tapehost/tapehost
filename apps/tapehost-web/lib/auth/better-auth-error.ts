type BetterAuthError = {
	message?: string | null;
	code?: string | null;
	status?: string | number | null;
};

export function betterAuthErrorMessage(
	error: BetterAuthError,
	fallback: string,
): string {
	const message = error.message?.trim();
	if (message) return message;
	if (error.code?.trim()) return error.code;
	if (error.status != null && `${error.status}`.trim()) {
		return String(error.status);
	}
	return fallback;
}