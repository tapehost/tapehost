/** True when auth/OTP mail can leave the API (Resend API key or SMTP). */
export const isAuthEmailDeliveryConfigured = (): boolean =>
	Boolean(
		process.env.RESEND_API_KEY?.trim() || process.env.SMTP_SERVER?.trim(),
	);

export const resolveAuthEmailFromAddress = (): string =>
	process.env.SMTP_FROM_ADDRESS?.trim() ||
	process.env.RESEND_FROM_ADDRESS?.trim() ||
	"";