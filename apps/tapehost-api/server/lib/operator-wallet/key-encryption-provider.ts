import type { OperatorKeyEncryptionContext } from "./encryption-context";

export interface KeyEncryptionProvider {
	readonly providerId: string;
	encrypt(plaintext: Uint8Array, context: OperatorKeyEncryptionContext): string;
	decrypt(ciphertext: string, context: OperatorKeyEncryptionContext): Uint8Array;
}

export class OperatorKeyEncryptionError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "OperatorKeyEncryptionError";
	}
}