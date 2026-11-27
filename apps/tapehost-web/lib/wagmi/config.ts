import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import {
	coinbaseWallet,
	injectedWallet,
	metaMaskWallet,
	rainbowWallet,
	walletConnectWallet,
} from "@rainbow-me/rainbowkit/wallets";
import { http, type Transport } from "wagmi";
import type { Chain } from "viem";
import {
	TAPEHOST_WALLET_AUTH_CHAINS,
	xLayerMainnet,
	xLayerTestnet,
} from "@/lib/wallet-auth/chains";
import { getSupportedWalletAuthChainIds } from "@/lib/wallet-auth/supported-chains";

const supportedIds = getSupportedWalletAuthChainIds();
const chains = TAPEHOST_WALLET_AUTH_CHAINS.filter((chain) =>
	supportedIds.includes(chain.id),
);

if (chains.length === 0) {
	chains.push(xLayerTestnet);
}

const transports = Object.fromEntries(
	chains.map((chain) => [chain.id, http()]),
) as Record<number, Transport>;

const walletConnectProjectId = () => {
	const fromEnv = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID?.trim();
	if (fromEnv) return fromEnv;
	if (import.meta.env.DEV) {
		console.warn(
			"[wagmi] Set VITE_WALLETCONNECT_PROJECT_ID for WalletConnect QR wallets (https://cloud.walletconnect.com). Installed browser wallets still work.",
		);
	}
	// RainbowKit requires a string; WC QR needs a real id from cloud.walletconnect.com.
	return "00000000000000000000000000000001";
};

/**
 * Scaffold-ETH style wallet list: MetaMask, Rainbow, Coinbase, WalletConnect, and
 * EIP-6963 / injected browsers — not a single generic `injected()` that often
 * resolves only to Coinbase when that extension is installed.
 */
export const wagmiConfig = getDefaultConfig({
	appName: "Tapehost",
	projectId: walletConnectProjectId(),
	chains: chains as [Chain, ...Chain[]],
	transports,
	ssr: false,
	wallets: [
		{
			groupName: "Popular",
			wallets: [
				metaMaskWallet,
				rainbowWallet,
				coinbaseWallet,
				walletConnectWallet,
			],
		},
		{
			groupName: "Browser",
			wallets: [injectedWallet],
		},
	],
});