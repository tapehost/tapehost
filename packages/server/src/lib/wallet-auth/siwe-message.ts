import { SiweMessage } from "siwe";
import {
	TAPEHOST_WALLET_SIWE_STATEMENT,
	parseWalletSiweChainIds,
} from "../../constants/wallet-auth";
import { normalizeWalletAddress } from "./addresses";
import { normalizeSiweDomain } from "./origin";

export type BuiltSiweChallenge = {
	message: string;
	nonce: string;
	issuedAt: string;
	expirationTime: string;
	domain: string;
	uri: string;
	chainId: number;
};

export const buildSiweChallengeMessage = (params: {
	domain: string;
	uri: string;
	walletAddress: string;
	chainId: number;
	nonce: string;
	issuedAt: Date;
	expirationTime: Date;
	statement?: string;
}): BuiltSiweChallenge => {
	const chainIds = parseWalletSiweChainIds();
	if (!chainIds.includes(params.chainId)) {
		throw new Error(`Chain ID ${params.chainId} is not allowed`);
	}

	const siwe = new SiweMessage({
		domain: params.domain,
		address: normalizeWalletAddress(params.walletAddress),
		statement: params.statement ?? TAPEHOST_WALLET_SIWE_STATEMENT,
		uri: params.uri,
		version: "1",
		chainId: params.chainId,
		nonce: params.nonce,
		issuedAt: params.issuedAt.toISOString(),
		expirationTime: params.expirationTime.toISOString(),
	});

	return {
		message: siwe.prepareMessage(),
		nonce: params.nonce,
		issuedAt: params.issuedAt.toISOString(),
		expirationTime: params.expirationTime.toISOString(),
		domain: params.domain,
		uri: params.uri,
		chainId: params.chainId,
	};
};

export const assertSiweMessageMatchesChallenge = (params: {
	message: string;
	expectedDomain: string;
	expectedUri: string;
	expectedNonce: string;
	expectedAddress: string;
	expectedChainId: number;
	now?: Date;
}) => {
	const siwe = new SiweMessage(params.message);

	if (
		normalizeSiweDomain(siwe.domain) !==
		normalizeSiweDomain(params.expectedDomain)
	) {
		throw new Error("SIWE domain mismatch");
	}
	if (siwe.uri !== params.expectedUri) {
		throw new Error("SIWE URI mismatch");
	}
	if (siwe.nonce !== params.expectedNonce) {
		throw new Error("SIWE nonce mismatch");
	}
	if (siwe.address.toLowerCase() !== params.expectedAddress.toLowerCase()) {
		throw new Error("SIWE address mismatch");
	}
	if (siwe.chainId !== params.expectedChainId) {
		throw new Error("SIWE chain ID mismatch");
	}

	const now = params.now ?? new Date();
	if (siwe.expirationTime) {
		const exp = new Date(siwe.expirationTime);
		if (now >= exp) {
			throw new Error("SIWE message expired");
		}
	}
	if (siwe.notBefore) {
		const nbf = new Date(siwe.notBefore);
		if (now < nbf) {
			throw new Error("SIWE message not yet valid");
		}
	}

	return siwe;
};