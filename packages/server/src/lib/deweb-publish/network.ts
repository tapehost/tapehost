/**
 * DeWEB / Tape publishing environments. Chain ID alone is not sufficient (e.g. 1952 harness vs public testnet).
 */
export const DEWEB_NETWORK_PROFILES = [
	"operator-testnet-1952",
	"operator-mainnet-196",
	"operator-mainnet-fork",
	"public-testnet-1952",
] as const;

/** Networks users may choose at deploy/redeploy time (v1). */
export const DEPLOYABLE_DEWEB_NETWORK_PROFILES = [
	"operator-testnet-1952",
	"operator-mainnet-196",
] as const;

export type DeployableDeWebNetworkProfile =
	(typeof DEPLOYABLE_DEWEB_NETWORK_PROFILES)[number];

export const DEFAULT_DEPLOYMENT_NETWORK_PROFILE: DeployableDeWebNetworkProfile =
	"operator-testnet-1952";

const DEPLOYABLE_SET = new Set<string>(DEPLOYABLE_DEWEB_NETWORK_PROFILES);

export function isDeployableDeWebNetworkProfile(
	value: string | undefined | null,
): value is DeployableDeWebNetworkProfile {
	return typeof value === "string" && DEPLOYABLE_SET.has(value);
}

export type DeWebNetworkProfile = (typeof DEWEB_NETWORK_PROFILES)[number];

const PROFILE_SET = new Set<string>(DEWEB_NETWORK_PROFILES);

export function isDeWebNetworkProfile(
	value: string | undefined | null,
): value is DeWebNetworkProfile {
	if (typeof value !== "string") {
		return false;
	}
	if (value === "operator-mainnet-fork") {
		return true;
	}
	return PROFILE_SET.has(value);
}

export function legacyMainnetProfileAlias(
	profile: string | undefined | null,
): DeWebNetworkProfile | null {
	if (profile === "operator-mainnet-fork") {
		return "operator-mainnet-196";
	}
	return null;
}

export function resolveDeWebNetworkProfile(snap: {
	profile?: string;
	networkProfile?: string;
}): DeWebNetworkProfile | null {
	const raw = snap.networkProfile ?? snap.profile;
	const aliased = legacyMainnetProfileAlias(raw);
	if (aliased) {
		return aliased;
	}
	if (isDeWebNetworkProfile(raw)) {
		return raw;
	}
	return null;
}

/** Expected chain IDs per network profile. */
export const NETWORK_PROFILE_CHAIN_ID: Partial<Record<DeWebNetworkProfile, number>> = {
	"operator-testnet-1952": 1952,
	"public-testnet-1952": 1952,
	"operator-mainnet-196": 196,
	"operator-mainnet-fork": 196,
};

export function assertChainMatchesNetwork(input: {
	networkProfile: DeWebNetworkProfile | null;
	chainId: number;
}): void {
	if (!input.networkProfile) {
		return;
	}
	const expected = NETWORK_PROFILE_CHAIN_ID[input.networkProfile];
	if (expected !== undefined && expected !== input.chainId) {
		throw new Error(
			`chainId ${input.chainId} does not match network profile ${input.networkProfile}`,
		);
	}
}

export function isPublicXLayerTestnetProfile(
	profile: DeWebNetworkProfile | null,
): boolean {
	return (
		profile === "operator-testnet-1952" || profile === "public-testnet-1952"
	);
}

export function isOperatorMainnet196Profile(
	profile: DeWebNetworkProfile | null,
): boolean {
	return (
		profile === "operator-mainnet-196" || profile === "operator-mainnet-fork"
	);
}

/** Tape viewer routes: `/testnet/{name|container}` vs root paths for mainnet. */
export function isTestnetTapeViewerProfile(
	profile: DeWebNetworkProfile | null,
): boolean {
	if (!profile || isOperatorMainnet196Profile(profile)) {
		return false;
	}
	return (
		profile === "operator-testnet-1952" || profile === "public-testnet-1952"
	);
}

export function networkDisplayName(profile: DeWebNetworkProfile | null): string {
	switch (profile) {
		case "operator-testnet-1952":
		case "public-testnet-1952":
			return "X Layer Testnet";
		case "operator-mainnet-196":
		case "operator-mainnet-fork":
			return "X Layer Mainnet";
		default:
			return "unknown";
	}
}