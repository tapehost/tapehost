export type DocsNetwork = "testnet" | "mainnet";

export const DOCS_NETWORK_STORAGE_KEY = "tapehost-docs-network";

export const DOCS_NETWORK_DEFAULT: DocsNetwork = "mainnet";

export function parseDocsNetwork(raw: string | null | undefined): DocsNetwork {
	if (raw === "testnet" || raw === "mainnet") {
		return raw;
	}
	return DOCS_NETWORK_DEFAULT;
}

const BROWSER_ORIGIN = "https://browser.tapehost.com";

export type DocsNetworkDetails = {
	profile: "operator-testnet-1952" | "operator-mainnet-196";
	chainId: number;
	shortLabel: string;
	chainLabel: string;
	okbContext: string;
	deployHint: string;
	viewerHome: string;
	viewerNameExample: string;
	viewerAddressExample: string;
	viewerRpcNote: string;
	tapeAreaNote: string;
};

export function docsNetworkDetails(network: DocsNetwork): DocsNetworkDetails {
	if (network === "mainnet") {
		return {
			profile: "operator-mainnet-196",
			chainId: 196,
			shortLabel: "Mainnet",
			chainLabel: "X Layer mainnet (chain 196)",
			okbContext: "live OKB",
			deployHint:
				"Choose **X Layer Mainnet** in the deploy network picker, or run `tapehost deploy --prod`.",
			viewerHome: BROWSER_ORIGIN,
			viewerNameExample: `${BROWSER_ORIGIN}/{name}.tape`,
			viewerAddressExample: `${BROWSER_ORIGIN}/0x…`,
			viewerRpcNote: "Chain reads use `/mainnet-rpc` on the browser origin.",
			tapeAreaNote:
				"`2` is the TapeKit area code for X Layer; `0` is the processor index.",
		};
	}
	return {
		profile: "operator-testnet-1952",
		chainId: 1952,
		shortLabel: "Testnet",
		chainLabel: "X Layer testnet (chain 1952)",
		okbContext: "testnet OKB (faucet OKB)",
		deployHint:
			"CLI and dashboard default for new deploys. Mirrors mainnet fees and publish steps.",
		viewerHome: `${BROWSER_ORIGIN}/testnet`,
		viewerNameExample: `${BROWSER_ORIGIN}/testnet/{name}.tape`,
		viewerAddressExample: `${BROWSER_ORIGIN}/testnet/0x…`,
		viewerRpcNote: "Chain reads use `/testnet-rpc` on the browser origin.",
		tapeAreaNote:
			"`2` is the TapeKit area code for X Layer; `0` is the processor index.",
	};
}