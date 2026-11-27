import { useConnectModal } from "@rainbow-me/rainbowkit";
import { useCallback } from "react";
import { useConnect, useConnectors } from "wagmi";

const pickFallbackConnector = (
	connectors: ReturnType<typeof useConnectors>,
) => {
	const preferred = connectors.find(
		(c) =>
			c.id === "metaMaskSDK" ||
			c.id === "metaMask" ||
			c.name.toLowerCase().includes("metamask"),
	);
	if (preferred) return preferred;
	const wc = connectors.find((c) => c.id === "walletConnect");
	if (wc) return wc;
	return (
		connectors.find((c) => c.type === "injected" || c.id === "injected") ??
		connectors[0]
	);
};

/** Opens RainbowKit’s connect modal (Scaffold-ETH pattern) when available. */
export const useEvmWalletConnect = () => {
	const { openConnectModal } = useConnectModal();
	const { connectAsync } = useConnect();
	const connectors = useConnectors();

	const openWalletModal = useCallback(async () => {
		if (openConnectModal) {
			openConnectModal();
			return;
		}
		const target = pickFallbackConnector(connectors);
		if (!target) {
			throw new Error("No wallet connector available");
		}
		await connectAsync({ connector: target });
	}, [connectAsync, connectors, openConnectModal]);

	return { openWalletModal, hasConnectModal: Boolean(openConnectModal) };
};