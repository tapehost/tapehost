/**
 * Wallet-first authentication (Stages 0–5).
 *
 * Source of truth: apps/tapehost-api/server/constants/wallet-auth.ts
 * Keep this file byte-identical when editing either copy.
 */


/** Master switch. Unset or any value other than `true` / `1` → disabled. */
export const TAPEHOST_WALLET_AUTH_ENABLED =
	process.env.TAPEHOST_WALLET_AUTH_ENABLED === "true" ||
	process.env.TAPEHOST_WALLET_AUTH_ENABLED === "1";

/**
 * EIP-4361 SIWE chain IDs allowed at verify time.
 * Default: X Layer testnet (TapeOut local dev). Override with comma-separated IDs.
 */
const DEFAULT_SIWE_CHAIN_IDS = [1952];

export const parseWalletSiweChainIds = (): number[] => {
	const raw = process.env.TAPEHOST_WALLET_SIWE_CHAIN_IDS?.trim();
	if (!raw) {
		return DEFAULT_SIWE_CHAIN_IDS;
	}
	const ids = raw
		.split(",")
		.map((part) => Number.parseInt(part.trim(), 10))
		.filter((id) => Number.isInteger(id) && id > 0);
	return ids.length > 0 ? [...new Set(ids)] : DEFAULT_SIWE_CHAIN_IDS;
};

/** Default chain ID for nonce requests when the client omits `chainId`. */
export const TAPEHOST_WALLET_SIWE_DEFAULT_CHAIN_ID = parseWalletSiweChainIds()[0];

/**
 * Bytes of entropy for `getNonce` (Stage 1). Better Auth SIWE stores the nonce
 * via `internalAdapter.createVerificationValue` (15-minute TTL in BA 1.6.23).
 */
export const TAPEHOST_WALLET_SIWE_NONCE_ENTROPY_BYTES = 32;

/** Challenge lifetime for `wallet_auth_challenge` (seconds). Default 10 minutes. */
export const TAPEHOST_WALLET_CHALLENGE_TTL_SEC = Number(
	process.env.TAPEHOST_WALLET_CHALLENGE_TTL_SEC ?? "600",
);

export const TAPEHOST_WALLET_SIWE_PROVIDER_ID = "siwe" as const;

/** `user.onboardingStep` while optional wallet profile onboarding is pending (Stage 3). */
export const TAPEHOST_WALLET_PROFILE_ONBOARDING_STEP = "wallet-profile" as const;

/** SIWE `statement` line shown in the wallet signing UI (EIP-4361). */
export const TAPEHOST_WALLET_SIWE_STATEMENT =
	process.env.TAPEHOST_WALLET_SIWE_STATEMENT?.trim() || "Sign in to Tapehost";

export const TAPEHOST_WALLET_LINK_SIWE_STATEMENT =
	process.env.TAPEHOST_WALLET_LINK_SIWE_STATEMENT?.trim() ||
	"Link this wallet to your Tapehost account";

export const TAPEHOST_WALLET_DELETE_SIWE_STATEMENT =
	process.env.TAPEHOST_WALLET_DELETE_SIWE_STATEMENT?.trim() ||
	"Confirm deletion of your Tapehost account";

export const TAPEHOST_WALLET_CHALLENGE_PURPOSE_LOGIN = "login" as const;
export const TAPEHOST_WALLET_CHALLENGE_PURPOSE_LINK = "link" as const;
export const TAPEHOST_WALLET_CHALLENGE_PURPOSE_DELETE = "account-deletion" as const;

/**
 * Planned rate limits (enforced in Stage 1 at challenge/verify routes).
 * Values are defaults; override via env if needed.
 */
export const TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_WINDOW_SEC = Number(
	process.env.TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_WINDOW_SEC ?? "60",
);
export const TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_MAX = Number(
	process.env.TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_MAX ?? "10",
);
export const TAPEHOST_WALLET_AUTH_VERIFY_RATE_LIMIT_WINDOW_SEC = Number(
	process.env.TAPEHOST_WALLET_AUTH_VERIFY_RATE_LIMIT_WINDOW_SEC ?? "60",
);
export const TAPEHOST_WALLET_AUTH_VERIFY_RATE_LIMIT_MAX = Number(
	process.env.TAPEHOST_WALLET_AUTH_VERIFY_RATE_LIMIT_MAX ?? "20",
);

/** @deprecated No longer used; wallet-first follows `TAPEHOST_WALLET_AUTH_ENABLED`. */
export const TAPEHOST_WALLET_AUTH_CUTOVER =
	process.env.TAPEHOST_WALLET_AUTH_CUTOVER === "true" ||
	process.env.TAPEHOST_WALLET_AUTH_CUTOVER === "1";

/** @deprecated No longer used. */
export const TAPEHOST_WALLET_AUTH_CUTOVER_ALL =
	process.env.TAPEHOST_WALLET_AUTH_CUTOVER_ALL === "true" ||
	process.env.TAPEHOST_WALLET_AUTH_CUTOVER_ALL === "1";

/** Wallet-first product lane: SIWE primary, email/password disabled in Better Auth. */
export const isWalletFirstProductLane = (): boolean =>
	TAPEHOST_WALLET_AUTH_ENABLED;