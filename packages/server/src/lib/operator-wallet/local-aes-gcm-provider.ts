import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import {
	OPERATOR_WALLET_FORMAT_VERSION,
	OPERATOR_WALLET_KEY_ID_LOCAL,
	OPERATOR_WALLET_PROVIDER_LOCAL,
} from "../../constants/operator-wallet";
import type { OperatorKeyEncryptionContext } from "./encryption-context";
import { serializeOperatorKeyEncryptionContext } from "./encryption-context";
import {
	OperatorKeyEncryptionError,
	type KeyEncryptionProvider,
} from "./key-encryption-provider";
import {
	loadOperatorWalletMasterKey,
	operatorWalletMasterKeyFingerprint,
} from "./master-key";

const CIPHERTEXT_PREFIX = `tapehost:opkey:v${OPERATOR_WALLET_FORMAT_VERSION}:`;
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

export class LocalAes256GcmKeyEncryptionProvider implements KeyEncryptionProvider {
	readonly providerId = OPERATOR_WALLET_PROVIDER_LOCAL;
	readonly keyId: string;

	private readonly key: Buffer;

	constructor(masterKey: Buffer) {
		if (masterKey.length !== 32) {
			throw new OperatorKeyEncryptionError(
				"local AES-256-GCM provider requires a 32-byte master key",
			);
		}
		this.key = masterKey;
		this.keyId = OPERATOR_WALLET_KEY_ID_LOCAL;
	}

	static fromEnvironment(): LocalAes256GcmKeyEncryptionProvider {
		return new LocalAes256GcmKeyEncryptionProvider(loadOperatorWalletMasterKey());
	}

	resolvedEncryptionKeyId(): string {
		return `${this.keyId}:${operatorWalletMasterKeyFingerprint(this.key)}`;
	}

	encrypt(plaintext: Uint8Array, context: OperatorKeyEncryptionContext): string {
		const aad = Buffer.from(serializeOperatorKeyEncryptionContext(context), "utf8");
		const iv = randomBytes(IV_LENGTH);
		const cipher = createCipheriv("aes-256-gcm", this.key, iv);
		cipher.setAAD(aad, { plaintextLength: plaintext.length });
		const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
		const tag = cipher.getAuthTag();
		const payload = Buffer.concat([iv, tag, encrypted]);
		return `${CIPHERTEXT_PREFIX}${payload.toString("base64")}`;
	}

	decrypt(ciphertext: string, context: OperatorKeyEncryptionContext): Uint8Array {
		if (!ciphertext.startsWith(CIPHERTEXT_PREFIX)) {
			throw new OperatorKeyEncryptionError(
				"unsupported or malformed operator key ciphertext format",
			);
		}
		let payload: Buffer;
		try {
			payload = Buffer.from(ciphertext.slice(CIPHERTEXT_PREFIX.length), "base64");
		} catch {
			throw new OperatorKeyEncryptionError("malformed operator key ciphertext");
		}
		if (payload.length < IV_LENGTH + AUTH_TAG_LENGTH + 1) {
			throw new OperatorKeyEncryptionError("malformed operator key ciphertext");
		}
		const iv = payload.subarray(0, IV_LENGTH);
		const tag = payload.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
		const encrypted = payload.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
		const aad = Buffer.from(serializeOperatorKeyEncryptionContext(context), "utf8");
		try {
			const decipher = createDecipheriv("aes-256-gcm", this.key, iv);
			decipher.setAAD(aad, { plaintextLength: encrypted.length });
			decipher.setAuthTag(tag);
			return new Uint8Array(
				Buffer.concat([decipher.update(encrypted), decipher.final()]),
			);
		} catch {
			throw new OperatorKeyEncryptionError(
				"operator key decryption failed (wrong key, tampered ciphertext, or context mismatch)",
			);
		}
	}
}