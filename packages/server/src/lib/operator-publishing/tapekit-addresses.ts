import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function defaultRepoRoot(): string {
	const configured = process.env.TAPEHOST_REPO_ROOT?.trim();
	if (configured) {
		return path.resolve(configured);
	}
	return path.resolve(
		path.dirname(fileURLToPath(import.meta.url)),
		"../../../../../",
	);
}

export type TapekitDeployAddresses = {
	factory: string;
	opener: string;
	siteRegistry: string;
	domainBinding: string;
	processor: string;
	transistors?: string;
};

const MAINNET_PINS = "config/addresses.mainnet-fork.json";
const TESTNET_PINS = "apps/testnet-contracts/config/addresses.testnet.json";

function loadJson(repoRoot: string, rel: string): TapekitDeployAddresses | null {
	const file = path.join(repoRoot, rel);
	if (!existsSync(file)) {
		return null;
	}
	const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
	if (!raw.factory || !raw.opener || !raw.siteRegistry || !raw.domainBinding || !raw.processor) {
		return null;
	}
	return {
		factory: raw.factory,
		opener: raw.opener,
		siteRegistry: raw.siteRegistry,
		domainBinding: raw.domainBinding,
		processor: raw.processor,
		transistors: raw.transistors,
	};
}

export function resolveTapekitAddressesForProfile(
	profile: string,
	repoRoot: string = defaultRepoRoot(),
): TapekitDeployAddresses | null {
	if (profile === "operator-mainnet-196" || profile === "operator-mainnet-fork") {
		return loadJson(repoRoot, MAINNET_PINS);
	}
	if (profile === "operator-testnet-1952") {
		return loadJson(repoRoot, TESTNET_PINS);
	}
	return null;
}