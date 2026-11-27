import type { operatorWallets } from "../../db/schema/operator-wallet";

export type OperatorWalletPublicMetadata = {
	id: string;
	operatorAddress: string;
	chainId: number;
	status: string;
	createdAt: Date;
};

const SENSITIVE_RESPONSE_KEYS = [
	"encryptedPrivateKey",
	"encryptionProvider",
	"encryptionKeyId",
	"encryptionFormatVersion",
	"customerUserId",
	"privateKey",
	"privateKeyHex",
	"ciphertext",
] as const;

export function toOperatorWalletPublicMetadata(
	row: typeof operatorWallets.$inferSelect,
): OperatorWalletPublicMetadata {
	return {
		id: row.id,
		operatorAddress: row.operatorAddress,
		chainId: row.chainId,
		status: row.status,
		createdAt: row.createdAt,
	};
}

/** Test helper: assert a client-facing payload never includes custody fields. */
export function assertOperatorWalletResponseIsPublicSafe(value: unknown): void {
	if (value === null || value === undefined) {
		return;
	}
	if (typeof value !== "object") {
		return;
	}
	const record = value as Record<string, unknown>;
	for (const key of SENSITIVE_RESPONSE_KEYS) {
		if (key in record) {
			throw new Error(`operator wallet response leaked sensitive field: ${key}`);
		}
	}
	const serialized = JSON.stringify(value);
	if (serialized.includes("tapehost:opkey:v")) {
		throw new Error("operator wallet response leaked ciphertext");
	}
}