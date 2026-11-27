import { xLayerMainnet, xLayerTestnet } from "./chains";

const DEFAULT_SIWE_CHAIN_IDS = [1952];

/** Parsed allowlist for wallet sign-in (mirrors API `TAPEHOST_WALLET_SIWE_CHAIN_IDS`). */
export const getSupportedWalletAuthChainIds = (): number[] => {
	const raw = import.meta.env.VITE_TAPEHOST_WALLET_SIWE_CHAIN_IDS?.trim();
	if (!raw) {
		return DEFAULT_SIWE_CHAIN_IDS;
	}
	const ids = raw
		.split(",")
		.map((part: string) => Number.parseInt(part.trim(), 10))
		.filter((id: number) => Number.isInteger(id) && id > 0);
	return ids.length > 0 ? [...new Set(ids)] : DEFAULT_SIWE_CHAIN_IDS;
};

export const getDefaultWalletAuthChainId = (): number =>
	getSupportedWalletAuthChainIds()[0] ?? DEFAULT_SIWE_CHAIN_IDS[0];

export const chainIdToName = (chainId: number): string => {
	if (chainId === xLayerTestnet.id) return xLayerTestnet.name;
	if (chainId === xLayerMainnet.id) return xLayerMainnet.name;
	return `Chain ${chainId}`;
};