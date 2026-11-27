export type DewebTapeBindingStatus =
  | "skipped"
  | "bound"
  | "already_live"
  | "binding_failed";

export type DewebTapeBindingSnapshot = {
  bindingStatus: DewebTapeBindingStatus;
  tapeName?: string;
  domainBindingAddress?: string;
  bindingTransactionHash?: string;
  paidUntil?: string;
  bindingVerifiedAt?: string;
  bindingError?: string;
  cpuIndex?: number;
  bindMonths?: number;
  bindValueWei?: string;
  attemptedAt?: string;
  status?: DewebTapeBindingStatus;
  domainBinding?: string;
  bindTxHash?: string;
  paidUntilUnix?: number;
  error?: string;
};

export type DewebPublishSnapshot = {
  profile: string;
  networkProfile?: string;
  chainId: number;
  container: string;
  tokenId: string;
  processor: string;
  siteRegistry: string;
  factory?: string;
  opener?: string;
  transactionHashes?: string[];
  publishedAt?: string;
  tapeBinding?: DewebTapeBindingSnapshot;
  websitePublished?: boolean;
  tapeUrlReady?: boolean;
  schemaVersion?: number;
};

const XLAYER_TESTNET_EXPLORER =
  import.meta.env.VITE_XLAYER_TESTNET_EXPLORER ??
  "https://www.okx.com/web3/explorer/xlayer-test";

import { tapeViewerUrlForContainer } from "../../../packages/server/src/lib/deweb-publish/tape-viewer-url";

const TAPE_LINK_BASE =
  import.meta.env.VITE_TAPE_LINK_BASE?.trim() ||
  import.meta.env.VITE_TAPE_VIEWER_BASE?.trim() ||
  "";

export const xlayerAddressUrl = (address: string) =>
  `${XLAYER_TESTNET_EXPLORER}/address/${address}`;

export const xlayerTxUrl = (hash: string) =>
  `${XLAYER_TESTNET_EXPLORER}/tx/${hash}`;

/** @deprecated Prefer `buildDewebTapeAccess` for Tape URL vs container resolution. */
export const tapeViewerUrl = (container: string) =>
  tapeViewerUrlForContainer(container, undefined, TAPE_LINK_BASE);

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
