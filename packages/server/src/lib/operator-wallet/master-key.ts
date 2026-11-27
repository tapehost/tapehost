import { createHash } from "node:crypto";
import { TAPEHOST_OPERATOR_WALLET_MASTER_KEY_ENV } from "../../constants/operator-wallet";

export class OperatorWalletMasterKeyError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "OperatorWalletMasterKeyError";
	}
}

export function decodeOperatorWalletMasterKey(raw: string): Buffer {
	const trimmed = raw.trim();
	if (!trimmed) {
		throw new OperatorWalletMasterKeyError(
			`${TAPEHOST_OPERATOR_WALLET_MASTER_KEY_ENV} is required`,
		);
	}
	let bytes: Buffer;
	if (/^0x[0-9a-fA-F]+$/.test(trimmed)) {
		bytes = Buffer.from(trimmed.slice(2), "hex");
	} else if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
		bytes = Buffer.from(trimmed, "hex");
	} else {
		try {
			bytes = Buffer.from(trimmed, "base64");
		} catch {
			throw new OperatorWalletMasterKeyError(
				`${TAPEHOST_OPERATOR_WALLET_MASTER_KEY_ENV} must be 32-byte hex or base64`,
			);
		}
	}
	if (bytes.length !== 32) {
		throw new OperatorWalletMasterKeyError(
			`${TAPEHOST_OPERATOR_WALLET_MASTER_KEY_ENV} must decode to exactly 32 bytes (got ${bytes.length})`,
		);
	}
	return bytes;
}

export function loadOperatorWalletMasterKey(): Buffer {
	const raw = process.env[TAPEHOST_OPERATOR_WALLET_MASTER_KEY_ENV];
	if (!raw?.trim()) {
		throw new OperatorWalletMasterKeyError(
			`${TAPEHOST_OPERATOR_WALLET_MASTER_KEY_ENV} is not set`,
		);
	}
	return decodeOperatorWalletMasterKey(raw);
}

export function operatorWalletMasterKeyFingerprint(key: Buffer): string {
	return createHash("sha256").update(key).digest("hex").slice(0, 16);
}