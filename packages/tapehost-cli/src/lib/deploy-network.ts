/** Network profiles the CLI may pass to tapehost-api deploy endpoints. */
export const CLI_DEPLOY_NETWORK_TESTNET = "operator-testnet-1952" as const;
export const CLI_DEPLOY_NETWORK_MAINNET = "operator-mainnet-196" as const;

export type CliDeployNetworkProfile =
	| typeof CLI_DEPLOY_NETWORK_TESTNET
	| typeof CLI_DEPLOY_NETWORK_MAINNET;

export function normalizeCliDeployNetworkProfile(
	value: string | undefined,
): CliDeployNetworkProfile | undefined {
	const raw = value?.trim();
	if (!raw) {
		return undefined;
	}
	if (raw === "operator-mainnet-fork") {
		return CLI_DEPLOY_NETWORK_MAINNET;
	}
	if (raw === CLI_DEPLOY_NETWORK_MAINNET || raw === CLI_DEPLOY_NETWORK_TESTNET) {
		return raw;
	}
	return undefined;
}

function envRequestsMainnetDeploy(): boolean {
	const raw = process.env.TAPEHOST_DEPLOY_PROD?.trim();
	return raw === "1" || raw === "true" || raw === "yes";
}

function networkProfileFromDeployEnv(): CliDeployNetworkProfile | null {
	const explicit = normalizeCliDeployNetworkProfile(
		process.env.TAPEHOST_DEPLOY_NETWORK?.trim(),
	);
	if (process.env.TAPEHOST_DEPLOY_NETWORK?.trim() && !explicit) {
		throw new Error(
			`invalid TAPEHOST_DEPLOY_NETWORK: ${process.env.TAPEHOST_DEPLOY_NETWORK?.trim()} (use operator-testnet-1952 or operator-mainnet-196)`,
		);
	}
	return explicit ?? null;
}

/**
 * Resolve DeWEB network for `tapehost deploy`.
 * Precedence: --prod → TAPEHOST_DEPLOY_PROD → TAPEHOST_DEPLOY_NETWORK → link default → testnet.
 */
export function resolveDeployNetworkProfile(input?: {
	prod?: boolean;
	linkDefaultNetwork?: CliDeployNetworkProfile;
}): CliDeployNetworkProfile {
	if (input?.prod === true || envRequestsMainnetDeploy()) {
		return CLI_DEPLOY_NETWORK_MAINNET;
	}
	const fromEnv = networkProfileFromDeployEnv();
	if (fromEnv) {
		return fromEnv;
	}
	if (input?.linkDefaultNetwork) {
		return input.linkDefaultNetwork;
	}
	return CLI_DEPLOY_NETWORK_TESTNET;
}

export function deployNetworkUnavailableMessage(
	profile: CliDeployNetworkProfile,
): string {
	if (profile === CLI_DEPLOY_NETWORK_MAINNET) {
		return "Mainnet deploy (X Layer 196, live OKB) is not available on this host.";
	}
	return "Testnet deploy is not available on this host.";
}

export function isMainnetDeployProfile(
	profile: CliDeployNetworkProfile,
): boolean {
	return profile === CLI_DEPLOY_NETWORK_MAINNET;
}