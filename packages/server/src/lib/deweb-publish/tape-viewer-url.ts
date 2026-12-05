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