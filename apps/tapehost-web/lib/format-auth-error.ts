type AuthClientError = {
	message?: string;
	code?: string;
	status?: string | number;
};

/** Better Auth often omits `message`; avoid empty Sonner toasts. */
export function formatAuthError(
	error: AuthClientError | null | undefined,
	fallback: string,
): string {
	if (!error) return fallback;
	const msg = error.message?.trim();
	if (msg) return msg;
	if (error.code) {
		return error.code.replace(/_/g, " ");
	}
	if (typeof error.status === "string" && error.status.trim()) {
		return error.status;
	}
	return fallback;
}