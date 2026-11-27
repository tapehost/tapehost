/** Better Auth paths that use email + password (not email OTP). */
export const isBetterAuthPasswordEmailPath = (path: string) =>
	path === "/sign-in/email" ||
	path.startsWith("/sign-up/email") ||
	path.startsWith("/forget-password") ||
	path.startsWith("/reset-password");

export const isBetterAuthEmailOtpPath = (path: string) =>
	path.startsWith("/sign-in/email-otp") || path.startsWith("/email-otp/");