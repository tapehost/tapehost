/**
 * DeWEB / Tape publishing environments. Chain ID alone is not sufficient (e.g. 1952 fork vs public testnet).
 */
export const DEWEB_NETWORK_PROFILES = [
	"operator-testnet-1952",
	"operator-mainnet-fork",
	"public-testnet-1952",
	"local-fork",
	"operator-delegated-fork",
] as const;

/** Networks users may choose at deploy/redeploy time (v1). */
export const DEPLOYABLE_DEWEB_NETWORK_PROFILES = [
	"operator-testnet-1952",
	"operator-mainnet-fork",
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
	return typeof value === "string" && PROFILE_SET.has(value);
}

export function resolveDeWebNetworkProfile(snap: {
	profile?: string;
	networkProfile?: string;
}): DeWebNetworkProfile | null {
	const raw = snap.networkProfile ?? snap.profile;
	if (isDeWebNetworkProfile(raw)) {
		return raw;
	}
	return null;
}

/** Expected chain IDs per network profile. */
export const NETWORK_PROFILE_CHAIN_ID: Partial<Record<DeWebNetworkProfile, number>> = {
	"operator-testnet-1952": 1952,
	"public-testnet-1952": 1952,
	"local-fork": 1952,
	"operator-delegated-fork": 1952,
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

export function isLocalForkProfile(profile: DeWebNetworkProfile | null): boolean {
	return (
		profile === "local-fork" ||
		profile === "operator-delegated-fork" ||
		profile === "operator-mainnet-fork"
	);
}

export function isOperatorMainnetForkProfile(
	profile: DeWebNetworkProfile | null,
): boolean {
	return profile === "operator-mainnet-fork";
}

/** Tape viewer routes: `/testnet/{name|container}` vs root paths for mainnet. */
export function isTestnetTapeViewerProfile(
	profile: DeWebNetworkProfile | null,
): boolean {
	if (!profile || isOperatorMainnetForkProfile(profile)) {
		return false;
	}
	return (
		profile === "operator-testnet-1952" ||
		profile === "public-testnet-1952" ||
		profile === "local-fork" ||
		profile === "operator-delegated-fork"
	);
}

export function networkDisplayName(profile: DeWebNetworkProfile | null): string {
	switch (profile) {
		case "operator-testnet-1952":
		case "public-testnet-1952":
			return "X Layer Testnet";
		case "local-fork":
			return "Local fork (1952)";
		case "operator-delegated-fork":
			return "Operator delegated fork";
		case "operator-mainnet-fork":
			return "Mainnet (local fork)";
		default:
			return "unknown";
	}
}