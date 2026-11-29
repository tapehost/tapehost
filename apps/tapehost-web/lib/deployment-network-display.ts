export function deploymentNetworkBadge(profile?: string | null): string {
	switch (profile) {
		case "operator-testnet-1952":
		case "public-testnet-1952":
			return "Testnet";
		case "operator-mainnet-fork":
			return "Mainnet (local fork)";
		case "local-fork":
		case "operator-delegated-fork":
			return "Local fork";
		default:
			return profile?.trim() ? profile : "Unknown network";
	}
}

export function resolveDeploymentNetworkProfile(row: {
	targetNetworkProfile?: string | null;
	dewebPublish?: { profile?: string; networkProfile?: string } | null;
}): string | null {
	return (
		row.dewebPublish?.networkProfile ??
		row.dewebPublish?.profile ??
		row.targetNetworkProfile ??
		null
	);
}