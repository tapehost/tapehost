import {
	type DewebPublishSnapshot,
	type DewebTapeBindingSnapshot,
	type DewebTapeBindingStatus,
} from "@/lib/tapekit";
import {
	resolveTapeLinkBase,
	tapeViewerUrlForContainer,
	tapeViewerUrlForName,
} from "../../../packages/server/src/lib/deweb-publish/tape-viewer-url";

const TAPE_LINK_BASE = resolveTapeLinkBase(
	import.meta.env.VITE_TAPE_LINK_BASE?.trim() ||
		import.meta.env.VITE_TAPE_VIEWER_BASE?.trim(),
);

const TESTNET_PROFILES = new Set([
	"operator-testnet-1952",
	"public-testnet-1952",
]);

const LOCAL_FORK_PROFILES = new Set([
	"local-fork",
	"operator-delegated-fork",
	"operator-mainnet-fork",
]);

export type TapeBindingAccessState =
	| "live"
	| "published_only"
	| "binding_failed"
	| "not_bound"
	| "expired"
	| "legacy";

export type DewebTapeAccess = {
	networkLabel: string;
	chainId: number;
	tapeName: string | null;
	tapeUrl: string | null;
	containerViewerUrl: string;
	container: string;
	tapeUrlReady: boolean;
	websitePublished: boolean;
	bindingStatus: DewebTapeBindingStatus | null;
	bindingTransactionHash: string | null;
	paidUntil: string | null;
	bindingError: string | null;
	bindingRetryAvailable: boolean;
	accessState: TapeBindingAccessState;
	primaryOpenHref: string | null;
};

function resolveNetworkProfile(snap: DewebPublishSnapshot): string | null {
	const raw = snap.networkProfile ?? snap.profile;
	return raw?.trim() ? raw : null;
}

function networkLabel(profile: string | null, chainId: number): string {
	if (profile && TESTNET_PROFILES.has(profile)) {
		return `X Layer Testnet (chain ${chainId})`;
	}
	if (profile === "operator-mainnet-fork") {
		return `Mainnet local fork (chain ${chainId})`;
	}
	if (profile && LOCAL_FORK_PROFILES.has(profile)) {
		return `Local fork (chain ${chainId})`;
	}
	if (chainId === 1952) {
		return `X Layer Testnet (chain ${chainId})`;
	}
	return `Chain ${chainId}`;
}

function normalizeBinding(
	raw: DewebTapeBindingSnapshot | undefined,
): DewebTapeBindingSnapshot | undefined {
	if (!raw) {
		return undefined;
	}
	const bindingStatus =
		raw.bindingStatus ??
		raw.status ??
		("skipped" as DewebTapeBindingStatus);
	return {
		...raw,
		bindingStatus,
		tapeName: raw.tapeName,
		domainBindingAddress:
			raw.domainBindingAddress ?? raw.domainBinding,
		bindingTransactionHash:
			raw.bindingTransactionHash ?? raw.bindTxHash,
		paidUntil:
			raw.paidUntil ??
			(raw.paidUntilUnix !== undefined && raw.paidUntilUnix !== 0
				? new Date(raw.paidUntilUnix * 1000).toISOString()
				: undefined),
		bindingError: raw.bindingError ?? raw.error,
	};
}

export function tapeViewerUrlForContainerWithBase(
	container: string,
	snap?: DewebPublishSnapshot,
): string {
	return tapeViewerUrlForContainer(container, snap, TAPE_LINK_BASE);
}

export function tapeViewerUrlForNameWithBase(
	tapeName: string,
	snap?: DewebPublishSnapshot,
): string {
	return tapeViewerUrlForName(tapeName, snap, TAPE_LINK_BASE);
}

function isTapeUrlReady(
	profile: string | null,
	snap: DewebPublishSnapshot,
): boolean {
	if (
		profile &&
		LOCAL_FORK_PROFILES.has(profile) &&
		profile !== "operator-mainnet-fork"
	) {
		return false;
	}
	if (snap.tapeUrlReady === true) {
		return true;
	}
	const status = normalizeBinding(snap.tapeBinding)?.bindingStatus;
	return status === "bound" || status === "already_live";
}

function bindingRetryAvailable(snap: DewebPublishSnapshot): boolean {
	const published = snap.websitePublished ?? Boolean(snap.container);
	if (!published || isTapeUrlReady(resolveNetworkProfile(snap), snap)) {
		return false;
	}
	const status = normalizeBinding(snap.tapeBinding)?.bindingStatus;
	return status === "binding_failed" || status === "skipped";
}

function paidUntilExpired(paidUntil: string | null): boolean {
	if (!paidUntil) {
		return false;
	}
	return new Date(paidUntil).getTime() < Date.now();
}

function resolveAccessState(input: {
	tapeUrlReady: boolean;
	websitePublished: boolean;
	binding: DewebTapeBindingSnapshot | undefined;
}): TapeBindingAccessState {
	if (input.tapeUrlReady) {
		return "live";
	}
	if (paidUntilExpired(input.binding?.paidUntil ?? null)) {
		return "expired";
	}
	if (input.binding?.bindingStatus === "binding_failed") {
		return "binding_failed";
	}
	if (input.websitePublished) {
		return "published_only";
	}
	if (!input.binding) {
		return "legacy";
	}
	return "not_bound";
}

export function buildDewebTapeAccess(
	snapshot: DewebPublishSnapshot,
): DewebTapeAccess {
	const profile = resolveNetworkProfile(snapshot);
	const binding = normalizeBinding(snapshot.tapeBinding);
	const tapeUrlReady = isTapeUrlReady(profile, snapshot);
	const tapeName = binding?.tapeName ?? null;
	const containerViewerUrl = tapeViewerUrlForContainerWithBase(
		snapshot.container,
		snapshot,
	);
	const tapeUrl =
		tapeUrlReady && tapeName
			? tapeViewerUrlForNameWithBase(tapeName, snapshot)
			: null;
	const websitePublished = snapshot.websitePublished ?? Boolean(snapshot.container);
	const accessState = resolveAccessState({
		tapeUrlReady,
		websitePublished,
		binding,
	});

	return {
		networkLabel: networkLabel(profile, snapshot.chainId),
		chainId: snapshot.chainId,
		tapeName,
		tapeUrl,
		containerViewerUrl,
		container: snapshot.container,
		tapeUrlReady,
		websitePublished,
		bindingStatus: binding?.bindingStatus ?? null,
		bindingTransactionHash: binding?.bindingTransactionHash ?? null,
		paidUntil: binding?.paidUntil ?? null,
		bindingError: binding?.bindingError ?? null,
		bindingRetryAvailable: bindingRetryAvailable(snapshot),
		accessState,
		primaryOpenHref: tapeUrl ?? (websitePublished ? containerViewerUrl : null),
	};
}