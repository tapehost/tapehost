import type { DeployableDeWebNetworkProfile } from "../deweb-publish/network";

export type AutoDeployNetworks = {
	autoDeployTestnet: boolean;
	autoDeployMainnet: boolean;
};

const LEGACY_TARGET_MAINNET = "mainnet";
const LEGACY_TARGET_BOTH = "both";

/** Resolve toggles from DB row (supports legacy autoDeployTarget column if still present). */
export function resolveAutoDeployNetworks(project: {
	autoDeployTestnet?: boolean | null;
	autoDeployMainnet?: boolean | null;
	autoDeployTarget?: string | null;
}): AutoDeployNetworks {
	if (
		project.autoDeployTestnet !== undefined &&
		project.autoDeployTestnet !== null &&
		project.autoDeployMainnet !== undefined &&
		project.autoDeployMainnet !== null
	) {
		return {
			autoDeployTestnet: project.autoDeployTestnet,
			autoDeployMainnet: project.autoDeployMainnet,
		};
	}
	const legacy = project.autoDeployTarget?.trim();
	if (legacy === LEGACY_TARGET_MAINNET) {
		return { autoDeployTestnet: false, autoDeployMainnet: true };
	}
	if (legacy === LEGACY_TARGET_BOTH) {
		return { autoDeployTestnet: true, autoDeployMainnet: true };
	}
	return { autoDeployTestnet: true, autoDeployMainnet: false };
}

export function networkProfilesForAutoDeployNetworks(
	networks: AutoDeployNetworks,
): DeployableDeWebNetworkProfile[] {
	const profiles: DeployableDeWebNetworkProfile[] = [];
	if (networks.autoDeployTestnet) {
		profiles.push("operator-testnet-1952");
	}
	if (networks.autoDeployMainnet) {
		profiles.push("operator-mainnet-196");
	}
	return profiles;
}

export function hasAutoDeployNetworkEnabled(networks: AutoDeployNetworks): boolean {
	return networks.autoDeployTestnet || networks.autoDeployMainnet;
}