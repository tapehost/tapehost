import { getAddress, isAddress } from "viem";
import {
	TAPEHOST_WALLET_AUTH_CHAINS,
	xLayerMainnet,
	xLayerTestnet,
} from "./chains";

export const resolveWalletAuthChain = (chainId?: number | null) => {
	if (chainId === xLayerMainnet.id) return xLayerMainnet;
	if (chainId === xLayerTestnet.id) return xLayerTestnet;
	return TAPEHOST_WALLET_AUTH_CHAINS[0];
};

/** Block explorer URL for an address (Scaffold-ETH-style `{base}/address/{checksum}`). */
export const getBlockExplorerAddressUrl = (
	address: string,
	chainId?: number | null,
): string | null => {
	if (!isAddress(address)) return null;
	const chain = resolveWalletAuthChain(chainId);
	const base = chain.blockExplorers?.default?.url;
	if (!base) return null;
	const checksum = getAddress(address);
	return `${base.replace(/\/$/, "")}/address/${checksum}`;
};