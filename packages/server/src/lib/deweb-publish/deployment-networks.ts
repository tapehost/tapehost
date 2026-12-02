import {
	DEFAULT_DEPLOYMENT_NETWORK_PROFILE,
	type DeployableDeWebNetworkProfile,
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
		networkProfile: "operator-mainnet-fork",
		label: "Mainnet",
		description: "X Layer Mainnet · Local fork (same contracts, no live OKB)",
		chainId: 1952,
	},
];

export const MAINNET_DEPLOY_UNAVAILABLE_MESSAGE =
	"Mainnet deployment is temporarily unavailable.";

export function isMainnetForkEnabled(
	env: NodeJS.ProcessEnv = process.env,
): boolean {
	return env.TAPEHOST_ENABLE_MAINNET_FORK?.trim() === "1";
}

/** Rejects explicit mainnet-fork deploy/preflight when the feature flag is off. */
export function assertMainnetForkDeployRequestedAllowed(
	networkProfile: string | undefined | null,
	env: NodeJS.ProcessEnv = process.env,
): void {
	if (
		networkProfile?.trim() === "operator-mainnet-fork" &&
		!isMainnetForkEnabled(env)
	) {
		throw new Error(MAINNET_DEPLOY_UNAVAILABLE_MESSAGE);
	}
}

export function listDeploymentNetworks(
	env: NodeJS.ProcessEnv = process.env,
): DeploymentNetworkOption[] {
	const options = DEPLOYMENT_NETWORK_OPTIONS.filter(
		(opt) =>
			opt.networkProfile !== "operator-mainnet-fork" || isMainnetForkEnabled(env),
	);
	return options.length > 0 ? options : [DEPLOYMENT_NETWORK_OPTIONS[0]!];
}

export function normalizeDeploymentNetworkProfile(
	value: string | undefined | null,
	env: NodeJS.ProcessEnv = process.env,
): DeployableDeWebNetworkProfile {
	const allowed = new Set(
		listDeploymentNetworks(env).map((o) => o.networkProfile),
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