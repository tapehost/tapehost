import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Hex } from "viem";
import { OperatorKeyEncryptionError } from "./key-encryption-provider";

export type GeneratedOperatorWalletKey = {
	address: `0x${string}`;
	/** Hex-encoded secp256k1 private key (0x-prefixed); caller must encrypt and discard. */
	privateKeyHex: Hex;
};

export function generateOperatorWalletKey(): GeneratedOperatorWalletKey {
	const privateKeyHex = generatePrivateKey();
	const account = privateKeyToAccount(privateKeyHex);
	return {
		address: account.address,
		privateKeyHex,
	};
}

export function assertNoPrivateKeyInMessage(message: string, privateKeyHex: Hex): void {
	const bare = privateKeyHex.toLowerCase().replace(/^0x/, "");
	if (message.toLowerCase().includes(bare) || message.toLowerCase().includes(privateKeyHex.toLowerCase())) {
		throw new OperatorKeyEncryptionError(
			"refusing to surface a message that contains a private key",
		);
	}
}