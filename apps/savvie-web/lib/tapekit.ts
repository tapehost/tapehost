export type DewebPublishSnapshot = {
	profile: string;
	chainId: number;
	container: string;
	tokenId: string;
	processor: string;
	siteRegistry: string;
	opener?: string;
	transactionHashes?: string[];
	publishedAt?: string;
};

const XLAYER_TESTNET_EXPLORER =
	import.meta.env.VITE_XLAYER_TESTNET_EXPLORER ??
	"https://www.okx.com/web3/explorer/xlayer-test";

const TAPE_VIEWER_BASE =
	import.meta.env.VITE_TAPE_VIEWER_BASE ??
	"/apps/deweb-viewer/web/testnet-viewer/index.html";

export const xlayerAddressUrl = (address: string) =>
	`${XLAYER_TESTNET_EXPLORER}/address/${address}`;

export const xlayerTxUrl = (hash: string) =>
	`${XLAYER_TESTNET_EXPLORER}/tx/${hash}`;

export const tapeViewerUrl = (container: string) =>
	`${TAPE_VIEWER_BASE}#${encodeURIComponent(container)}`;

export const dewebContractLinks = (snap: DewebPublishSnapshot) => {
	const items: { label: string; address: string }[] = [
		{ label: "Site container", address: snap.container },
		{ label: "SiteRegistry", address: snap.siteRegistry },
		{ label: "Processor", address: snap.processor },
	];
	if (snap.opener) {
		items.push({ label: "Opener", address: snap.opener });
	}
	return items;
};