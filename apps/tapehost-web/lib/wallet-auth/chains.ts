import { defineChain } from "viem";

const testnetRpc =
	import.meta.env.VITE_XLAYER_TESTNET_RPC?.trim() ||
	"https://testrpc.xlayer.tech/terigon";

const mainnetRpc =
	import.meta.env.VITE_XLAYER_MAINNET_RPC?.trim() || "https://rpc.xlayer.tech";

export const xLayerTestnet = defineChain({
	id: 1952,
	name: "X Layer Testnet",
	nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
	rpcUrls: {
		default: { http: [testnetRpc] },
	},
	blockExplorers: {
		default: { name: "OKLink", url: "https://www.oklink.com/xlayer-test" },
	},
});

export const xLayerMainnet = defineChain({
	id: 196,
	name: "X Layer",
	nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
	rpcUrls: {
		default: { http: [mainnetRpc] },
	},
	blockExplorers: {
		default: { name: "OKLink", url: "https://www.oklink.com/xlayer" },
	},
});

export const TAPEHOST_WALLET_AUTH_CHAINS = [xLayerTestnet, xLayerMainnet] as const;