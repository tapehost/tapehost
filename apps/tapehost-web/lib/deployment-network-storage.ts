import type { DeployableNetworkProfile } from "@/components/dashboard/application/deployments/deployment-network-modal";

const PREFIX = "tapehost:deploy-network:";

export function readStoredDeployNetwork(
	applicationId: string,
): DeployableNetworkProfile | null {
	if (typeof window === "undefined") {
		return null;
	}
	const raw = localStorage.getItem(`${PREFIX}${applicationId}`);
	if (
		raw === "operator-testnet-1952" ||
		raw === "operator-mainnet-fork"
	) {
		return raw;
	}
	return null;
}

export function writeStoredDeployNetwork(
	applicationId: string,
	profile: DeployableNetworkProfile,
) {
	if (typeof window === "undefined") {
		return;
	}
	localStorage.setItem(`${PREFIX}${applicationId}`, profile);
}