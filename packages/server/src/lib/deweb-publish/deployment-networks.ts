import {
	DEFAULT_DEPLOYMENT_NETWORK_PROFILE,
	type DeployableDeWebNetworkProfile,
	legacyMainnetProfileAlias,
} from "./network";

export type DeploymentNetworkOption = {
	networkProfile: DeployableDeWebNetworkProfile;
	label: string;
	description: string;
	chainId: number;
	default?: boolean;
};

const DEPLOYMENT_NETWORK_OPTIONS: DeploymentNetworkOption[] = [
	{
		networkProfile: "operator-testnet-1952",
		label: "Testnet",
		description: "X Layer Testnet · Default",
		chainId: 1952,
		default: true,
	},
	{
		networkProfile: "operator-mainnet-196",
		label: "Mainnet",
		description: "X Layer Mainnet · Live OKB",
		chainId: 196,
	},
];

export function listDeploymentNetworks(): DeploymentNetworkOption[] {
	return [...DEPLOYMENT_NETWORK_OPTIONS];
}

export function normalizeDeploymentNetworkProfile(
	value: string | undefined | null,
): DeployableDeWebNetworkProfile {
	const aliased = legacyMainnetProfileAlias(value);
	if (aliased) {
		return aliased;
	}
	const allowed = new Set(
		listDeploymentNetworks().map((o) => o.networkProfile),
	);
	const raw = value?.trim();
	if (raw && allowed.has(raw as DeployableDeWebNetworkProfile)) {
		return raw as DeployableDeWebNetworkProfile;
	}
	return DEFAULT_DEPLOYMENT_NETWORK_PROFILE;
}

export function deploymentNetworkShortLabel(
	profile: DeployableDeWebNetworkProfile,
): string {
	const match = DEPLOYMENT_NETWORK_OPTIONS.find(
		(o) => o.networkProfile === profile,
	);
	return match?.label ?? profile;
}