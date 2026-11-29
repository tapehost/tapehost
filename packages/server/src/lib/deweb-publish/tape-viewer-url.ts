import type { DewebPublishSnapshot } from "../../db/schema/deployment";
import {
	isTestnetTapeViewerProfile,
	resolveDeWebNetworkProfile,
} from "./network";

/**
 * Testnet Tape links: `/{base}/testnet/1.2.344.tape`.
 * Mainnet (incl. operator mainnet fork): `/{base}/1.2.344.tape`.
 * Override base with `TAPEHOST_TAPE_LINK_BASE` / `VITE_TAPE_LINK_BASE`.
 */
export const TAPE_NAME_PATH =
	/^\/[0-9]+(?:\.[0-9]+)+\.tape(?:\/.*)?$/i;

export const TESTNET_TAPE_NAME_PATH =
	/^\/testnet\/[0-9]+(?:\.[0-9]+)+\.tape(?:\/.*)?$/i;

export const CONTAINER_PATH = /^\/0x[0-9a-fA-F]{40}(?:\/.*)?$/;

export const TESTNET_CONTAINER_PATH =
	/^\/testnet\/0x[0-9a-fA-F]{40}(?:\/.*)?$/;

/** @deprecated Use path-style `tapeViewerUrlForName`; legacy deep viewer entry for bookmarks. */
export const DEFAULT_TAPE_VIEWER_BASE =
	"/apps/deweb-viewer/web/testnet-viewer/index.html";

export const TESTNET_VIEWER_PATH_PREFIX = "/testnet";

export function resolveTapeLinkBase(base?: string): string {
	const raw = base?.trim();
	if (raw !== undefined) {
		return raw.replace(/\/+$/, "");
	}
	return "";
}

export function tapeViewerPathPrefix(
	snap?: Pick<DewebPublishSnapshot, "profile" | "networkProfile" | "chainId">,
): string {
	const profile = snap ? resolveDeWebNetworkProfile(snap) : null;
	if (profile) {
		return isTestnetTapeViewerProfile(profile)
			? TESTNET_VIEWER_PATH_PREFIX
			: "";
	}
	if (snap?.chainId === 1952) {
		return TESTNET_VIEWER_PATH_PREFIX;
	}
	if (snap?.chainId === 196) {
		return "";
	}
	return "";
}

function joinTapeViewerPath(
	root: string,
	prefix: string,
	segment: string,
): string {
	const path = prefix ? `${prefix}/${segment}` : `/${segment}`;
	return root ? `${root}${path}` : path;
}

export function tapeViewerUrlForName(
	tapeName: string,
	snap?: DewebPublishSnapshot,
	base?: string,
): string {
	const root = resolveTapeLinkBase(base);
	const name = tapeName.trim();
	if (!name) {
		throw new Error("tapeViewerUrlForName: empty tape name");
	}
	const prefix = tapeViewerPathPrefix(snap);
	return joinTapeViewerPath(root, prefix, name);
}

export function tapeViewerUrlForContainer(
	container: string,
	snap?: DewebPublishSnapshot,
	base?: string,
): string {
	const root = resolveTapeLinkBase(base);
	const c = container.trim();
	if (!/^0x[0-9a-fA-F]{40}$/.test(c)) {
		throw new Error("tapeViewerUrlForContainer: invalid container");
	}
	const prefix = tapeViewerPathPrefix(snap);
	return joinTapeViewerPath(root, prefix, c);
}

/** Legacy viewer entry with harness overrides + hash (old deploy / dev only). */
export function harnessQueryFromSnapshot(
	snap: Pick<
		DewebPublishSnapshot,
		"factory" | "siteRegistry" | "opener" | "tapeBinding"
	>,
): string {
	const q = new URLSearchParams();
	if (snap.factory?.trim()) q.set("factory", snap.factory.trim());
	if (snap.siteRegistry?.trim())
		q.set("siteRegistry", snap.siteRegistry.trim());
	if (snap.opener?.trim()) q.set("opener", snap.opener.trim());
	const bind =
		snap.tapeBinding?.domainBindingAddress ?? snap.tapeBinding?.domainBinding;
	if (bind?.trim() && !/^0x0{40}$/i.test(bind.trim())) {
		q.set("domainBinding", bind.trim());
	}
	const s = q.toString();
	return s ? `?${s}` : "";
}

export function tapeViewerLegacyUrlForName(
	tapeName: string,
	snap?: DewebPublishSnapshot,
	viewerBase = DEFAULT_TAPE_VIEWER_BASE,
): string {
	const qs = snap ? harnessQueryFromSnapshot(snap) : "";
	const hash = `/${encodeURIComponent(tapeName)}`;
	return `${viewerBase}${qs}#${hash}`;
}

export function tapeViewerLegacyUrlForContainer(
	container: string,
	snap?: DewebPublishSnapshot,
	viewerBase = DEFAULT_TAPE_VIEWER_BASE,
): string {
	const qs = snap ? harnessQueryFromSnapshot(snap) : "";
	return `${viewerBase}${qs}#${encodeURIComponent(container)}`;
}