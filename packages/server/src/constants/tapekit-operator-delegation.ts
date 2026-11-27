/** Max TTL customers may grant (seconds). */
export const TAPEHOST_TAPEKIT_OPERATOR_TTL_MAX_SECONDS_ENV =
	"TAPEHOST_TAPEKIT_OPERATOR_TTL_MAX_SECONDS";

/** Default TTL suggested in customer UX (seconds). */
export const TAPEHOST_TAPEKIT_OPERATOR_TTL_DEFAULT_SECONDS_ENV =
	"TAPEHOST_TAPEKIT_OPERATOR_TTL_DEFAULT_SECONDS";

/** Optional RPC override for on-chain reconciliation (e.g. local Anvil fork). */
export const TAPEHOST_TAPEKIT_OPERATOR_RPC_ENV = "TAPEHOST_TAPEKIT_OPERATOR_RPC";

const DEFAULT_MAX_TTL = 7 * 24 * 60 * 60;
const DEFAULT_SUGGESTED_TTL = 24 * 60 * 60;

export function resolveTapekitOperatorTtlMaxSeconds(): number {
	const raw = process.env[TAPEHOST_TAPEKIT_OPERATOR_TTL_MAX_SECONDS_ENV]?.trim();
	if (!raw) {
		return DEFAULT_MAX_TTL;
	}
	const n = Number.parseInt(raw, 10);
	return Number.isInteger(n) && n > 0 ? n : DEFAULT_MAX_TTL;
}

export function resolveTapekitOperatorTtlDefaultSeconds(): number {
	const raw = process.env[TAPEHOST_TAPEKIT_OPERATOR_TTL_DEFAULT_SECONDS_ENV]?.trim();
	const max = resolveTapekitOperatorTtlMaxSeconds();
	if (!raw) {
		return Math.min(DEFAULT_SUGGESTED_TTL, max);
	}
	const n = Number.parseInt(raw, 10);
	if (!Number.isInteger(n) || n <= 0) {
		return Math.min(DEFAULT_SUGGESTED_TTL, max);
	}
	return Math.min(n, max);
}

export const TAPEKIT_OPERATOR_DELEGATION_ABI = [
	{
		type: "function",
		name: "setOperator",
		inputs: [
			{ name: "container", type: "address" },
			{ name: "op", type: "address" },
			{ name: "ttl", type: "uint256" },
		],
		outputs: [],
		stateMutability: "nonpayable",
	},
	{
		type: "event",
		name: "OperatorSet",
		inputs: [
			{ name: "container", type: "address", indexed: true },
			{ name: "operator", type: "address", indexed: false },
			{ name: "setBy", type: "address", indexed: false },
			{ name: "until", type: "uint40", indexed: false },
		],
	},
] as const;

export const ERC721_OWNER_OF_ABI = [
	{
		type: "function",
		name: "ownerOf",
		inputs: [{ name: "tokenId", type: "uint256" }],
		outputs: [{ name: "owner", type: "address" }],
		stateMutability: "view",
	},
] as const;

export const TAPEKIT_OPERATOR_PERMISSIONS_UX = {
	allowed: [
		"Upload and update site files (putFile, appendChunk)",
		"Change which file serves as fallback (setFallback)",
		"Remove site files (removeFile)",
	],
	denied: [
		"Grant operator access to anyone else (setOperator)",
		"Bind domains (DomainBinding.bind)",
		"Transfer or sell your circuit NFT",
	],
	warnings: [
		"Operator access is per container and expires after the TTL you choose.",
		"Revoking requires a wallet transaction from the NFT holder.",
		"If you transfer the NFT, Tapehost's operator can still edit the site until you revoke or the TTL expires.",
	],
} as const;