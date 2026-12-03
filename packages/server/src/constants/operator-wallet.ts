/** Operator-wallet encryption master key — exactly 32 raw bytes after decode (hex or base64). */
export const TAPEHOST_OPERATOR_WALLET_MASTER_KEY_ENV =
	"TAPEHOST_OPERATOR_WALLET_MASTER_KEY";

/** Logical environment label bound into encryption context (defaults to NODE_ENV). */
export const TAPEHOST_OPERATOR_WALLET_ENV_ENV = "TAPEHOST_OPERATOR_WALLET_ENV";

/** Comma-separated allowlist of chain IDs for operator wallet provisioning (default: X Layer testnet). */
export const TAPEHOST_OPERATOR_WALLET_CHAIN_IDS_ENV = "TAPEHOST_OPERATOR_WALLET_CHAIN_IDS";

export const OPERATOR_WALLET_PROVIDER_LOCAL = "local-aes-256-gcm" as const;

export const OPERATOR_WALLET_KEY_ID_LOCAL = "local:v1" as const;

export const OPERATOR_WALLET_FORMAT_VERSION = 1;

export const OPERATOR_WALLET_ENCRYPTION_PURPOSE =
	"operator-wallet-private-key" as const;

export const OPERATOR_WALLET_STATUS_ACTIVE = "active" as const;
export const OPERATOR_WALLET_STATUS_DISABLED = "disabled" as const;

export type OperatorWalletStatus =
	| typeof OPERATOR_WALLET_STATUS_ACTIVE
	| typeof OPERATOR_WALLET_STATUS_DISABLED;

/** Hard-blocked chain IDs (Ethereum mainnet and other mains must not be enabled here). */
export const OPERATOR_WALLET_FORBIDDEN_CHAIN_IDS = [1] as const;

const DEFAULT_OPERATOR_WALLET_CHAIN_IDS = [1952];

export function parseOperatorWalletChainIds(): number[] {
	const raw = process.env[TAPEHOST_OPERATOR_WALLET_CHAIN_IDS_ENV]?.trim();
	if (!raw) {
		return [...DEFAULT_OPERATOR_WALLET_CHAIN_IDS];
	}
	const ids = raw
		.split(",")
		.map((part) => Number.parseInt(part.trim(), 10))
		.filter((id) => Number.isInteger(id) && id > 0);
	return ids.length > 0 ? [...new Set(ids)] : [...DEFAULT_OPERATOR_WALLET_CHAIN_IDS];
}

export function resolveDefaultOperatorWalletChainId(): number {
	return parseOperatorWalletChainIds()[0];
}

export function isOperatorWalletChainAllowed(chainId: number): boolean {
	if (!Number.isInteger(chainId) || chainId <= 0) {
		return false;
	}
	if (OPERATOR_WALLET_FORBIDDEN_CHAIN_IDS.includes(chainId as 1)) {
		return false;
	}
	return parseOperatorWalletChainIds().includes(chainId);
}

/** Custodied EOAs may sign publishes on any allowed operator chain (e.g. 1952 wallet → 196 fork). */
export function operatorWalletAcceptsSigningChainId(
	walletChainId: number,
	txChainId: number,
): boolean {
	if (walletChainId === txChainId) {
		return true;
	}
	return (
		isOperatorWalletChainAllowed(walletChainId) &&
		isOperatorWalletChainAllowed(txChainId)
	);
}

export const OPERATOR_WALLET_LIFECYCLE_PROVISIONED = "provisioned" as const;
export const OPERATOR_WALLET_LIFECYCLE_PROVISION_RETURNED =
	"provision_returned_existing" as const;
export const OPERATOR_WALLET_LIFECYCLE_DISABLED = "disabled" as const;
export const OPERATOR_WALLET_LIFECYCLE_REENABLED = "reenabled" as const;
export const OPERATOR_WALLET_LIFECYCLE_REJECTED_UNSUPPORTED_CHAIN =
	"rejected_unsupported_chain" as const;
export const OPERATOR_WALLET_LIFECYCLE_REJECTED_CHAIN_MISMATCH =
	"rejected_chain_mismatch" as const;
export const OPERATOR_WALLET_LIFECYCLE_REJECTED_DISABLED_WALLET =
	"rejected_disabled_wallet_exists" as const;
export const OPERATOR_WALLET_LIFECYCLE_REJECTED_CORRUPTED_CIPHERTEXT =
	"rejected_corrupted_ciphertext" as const;
export const OPERATOR_WALLET_LIFECYCLE_REJECTED_ADDRESS_MISMATCH =
	"rejected_address_mismatch" as const;
export const OPERATOR_WALLET_LIFECYCLE_REJECTED_ENCRYPTION_UNAVAILABLE =
	"rejected_encryption_unavailable" as const;
export const OPERATOR_WALLET_LIFECYCLE_REJECTED_DUPLICATE_CONFLICT =
	"rejected_duplicate_conflict" as const;

/** Internal bearer for POST /internal/operator-signing/sign (falls back to DEPLOYMENT_WORKER_TOKEN). */
/** OKB wei threshold for low-balance UX (default 0.01 OKB). */
export const TAPEHOST_OPERATOR_LOW_BALANCE_WARNING_WEI_ENV =
	"TAPEHOST_OPERATOR_LOW_BALANCE_WARNING_WEI";

/** Publish-time floor used by Go worker; also used as fallback for warning threshold. */
export const TAPEHOST_OPERATOR_MIN_BALANCE_WEI_ENV = "TAPEHOST_OPERATOR_MIN_BALANCE_WEI";

const DEFAULT_OPERATOR_LOW_BALANCE_WARNING_WEI = 10_000_000_000_000_000n;

export function resolveOperatorLowBalanceWarningThresholdWei(): bigint {
	const primary = process.env[TAPEHOST_OPERATOR_LOW_BALANCE_WARNING_WEI_ENV]?.trim();
	const fallback = process.env[TAPEHOST_OPERATOR_MIN_BALANCE_WEI_ENV]?.trim();
	const raw = primary || fallback;
	if (!raw) {
		return DEFAULT_OPERATOR_LOW_BALANCE_WARNING_WEI;
	}
	try {
		const parsed = BigInt(raw);
		if (parsed < 0n) {
			return DEFAULT_OPERATOR_LOW_BALANCE_WARNING_WEI;
		}
		return parsed;
	} catch {
		return DEFAULT_OPERATOR_LOW_BALANCE_WARNING_WEI;
	}
}

export function resolveOperatorNetworkName(chainId: number): string {
	switch (chainId) {
		case 1952:
			return "X Layer Testnet";
		case 196:
			return "X Layer Mainnet";
		default:
			return `Chain ${chainId}`;
	}
}

export const OPERATOR_NATIVE_SYMBOL = "OKB" as const;

export const TAPEHOST_OPERATOR_SIGNING_TOKEN_ENV = "TAPEHOST_OPERATOR_SIGNING_TOKEN";

/** Comma-separated lowercase contract addresses allowed as legacy tx `to` for deweb_testnet_publish. */
export const TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV = "TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO";

export const OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_PUBLISH =
	"deweb_testnet_publish" as const;

export const OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_BIND =
	"deweb_testnet_bind" as const;

export const BIND_FUNCTION_SELECTOR = "0x69e292ce" as const;

export const OPERATOR_SIGNING_ALLOWED_OPERATIONS = [
	OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_PUBLISH,
	OPERATOR_SIGNING_OPERATION_DEWEB_TESTNET_BIND,
] as const;

export type OperatorSigningOperationType =
	(typeof OPERATOR_SIGNING_ALLOWED_OPERATIONS)[number];

export const OPERATOR_WALLET_LIFECYCLE_TRANSACTION_SIGNED =
	"transaction_signed" as const;

export const OPERATOR_WALLET_LIFECYCLE_FUNDS_TRANSFERRED =
	"funds_transferred" as const;

export type OperatorWalletLifecycleEventType =
	| typeof OPERATOR_WALLET_LIFECYCLE_PROVISIONED
	| typeof OPERATOR_WALLET_LIFECYCLE_PROVISION_RETURNED
	| typeof OPERATOR_WALLET_LIFECYCLE_DISABLED
	| typeof OPERATOR_WALLET_LIFECYCLE_REENABLED
	| typeof OPERATOR_WALLET_LIFECYCLE_REJECTED_UNSUPPORTED_CHAIN
	| typeof OPERATOR_WALLET_LIFECYCLE_REJECTED_CHAIN_MISMATCH
	| typeof OPERATOR_WALLET_LIFECYCLE_REJECTED_DISABLED_WALLET
	| typeof OPERATOR_WALLET_LIFECYCLE_REJECTED_CORRUPTED_CIPHERTEXT
	| typeof OPERATOR_WALLET_LIFECYCLE_REJECTED_ADDRESS_MISMATCH
	| typeof OPERATOR_WALLET_LIFECYCLE_REJECTED_ENCRYPTION_UNAVAILABLE
	| typeof OPERATOR_WALLET_LIFECYCLE_REJECTED_DUPLICATE_CONFLICT
	| typeof OPERATOR_WALLET_LIFECYCLE_TRANSACTION_SIGNED
	| typeof OPERATOR_WALLET_LIFECYCLE_FUNDS_TRANSFERRED;