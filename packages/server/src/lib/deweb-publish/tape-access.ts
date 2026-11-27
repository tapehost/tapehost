import type { DewebPublishSnapshot } from "../../db/schema/deployment";
import {
	networkDisplayName,
	resolveDeWebNetworkProfile,
	type DeWebNetworkProfile,
} from "./network";
import {
	bindingRetryAvailable,
	isTapeUrlReadyForNetwork,
	normalizeDewebPublishSnapshot,
} from "./snapshot";

import {
	DEFAULT_TAPE_VIEWER_BASE,
	tapeViewerUrlForContainer,
	tapeViewerUrlForName,
} from "./tape-viewer-url";

export {
	DEFAULT_TAPE_VIEWER_BASE,
	tapeViewerUrlForContainer,
	tapeViewerUrlForName,
} from "./tape-viewer-url";

export type DeploymentTapeAccess = {
	deploymentId: string;
	networkProfile: string | null;
	network: string;
	chainId: number;
	container: string;
	tokenId: string;
	processor: string;
	siteRegistry: string;
	opener?: string;
	tapeName: string | null;
	tapeUrl: string | null;
	containerViewerUrl: string;
	tapeUrlReady: boolean;
	websitePublished: boolean;
	bindingStatus: string | null;
	domainBindingAddress: string | null;
	bindingTransactionHash: string | null;
	paidUntil: string | null;
	bindingVerifiedAt: string | null;
	bindingError: string | null;
	bindingRetryAvailable: boolean;
	publishedAt: string | null;
	onChainTransactionHashes: string[];
};

export type BuildTapeAccessOptions = {
	/** e.g. `https://tapeout.link` or `` for same-origin `/name.tape` */
	tapeLinkBase?: string;
	/** @deprecated use tapeLinkBase */
	tapeViewerBase?: string;
};

export function buildDeploymentTapeAccess(
	deploymentId: string,
	raw: DewebPublishSnapshot | null | undefined,
	options: BuildTapeAccessOptions = {},
): DeploymentTapeAccess | null {
	const snap = normalizeDewebPublishSnapshot(raw);
	if (!snap) {
		return null;
	}
	const networkProfile = resolveDeWebNetworkProfile(snap);
	const base =
		options.tapeLinkBase ??
		options.tapeViewerBase ??
		process.env.TAPEHOST_TAPE_LINK_BASE?.trim() ??
		"";
	const binding = snap.tapeBinding;
	const tapeUrlReady = isTapeUrlReadyForNetwork(networkProfile, snap);
	const tapeName = binding?.tapeName ?? null;
	const tapeUrl =
		tapeUrlReady && tapeName
			? tapeViewerUrlForName(tapeName, snap, base)
			: tapeUrlReady
				? tapeViewerUrlForContainer(snap.container, snap, base)
				: null;

	return {
		deploymentId,
		networkProfile,
		network: networkDisplayName(networkProfile),
		chainId: snap.chainId,
		container: snap.container,
		tokenId: snap.tokenId,
		processor: snap.processor,
		siteRegistry: snap.siteRegistry,
		opener: snap.opener,
		tapeName,
		tapeUrl,
		containerViewerUrl: tapeViewerUrlForContainer(snap.container, snap, base),
		tapeUrlReady,
		websitePublished: snap.websitePublished === true,
		bindingStatus: binding?.bindingStatus ?? null,
		domainBindingAddress: binding?.domainBindingAddress ?? null,
		bindingTransactionHash: binding?.bindingTransactionHash ?? null,
		paidUntil: binding?.paidUntil ?? null,
		bindingVerifiedAt: binding?.bindingVerifiedAt ?? null,
		bindingError: binding?.bindingError ?? null,
		bindingRetryAvailable: bindingRetryAvailable(snap),
		publishedAt: snap.publishedAt ?? null,
		onChainTransactionHashes: snap.transactionHashes ?? [],
	};
}