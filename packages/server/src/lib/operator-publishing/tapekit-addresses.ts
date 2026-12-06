import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAddress, isAddress } from "viem";
import mainnetBundled from "../../../../../config/addresses.mainnet-fork.json";
import testnetBundled from "../../../../../apps/testnet-contracts/config/addresses.testnet.json";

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

function checksumPinAddress(value: string): string {
	if (!isAddress(value)) {
		return value;
	}
	return getAddress(value);
}

function parsePins(raw: Record<string, string>): TapekitDeployAddresses | null {
	if (
		!raw.factory ||
		!raw.opener ||
		!raw.siteRegistry ||
		!raw.domainBinding ||
		!raw.processor
	) {
		return null;
	}
	return {
		factory: checksumPinAddress(raw.factory),
		opener: checksumPinAddress(raw.opener),
		siteRegistry: checksumPinAddress(raw.siteRegistry),
		domainBinding: checksumPinAddress(raw.domainBinding),
		processor: checksumPinAddress(raw.processor),
		transistors: raw.transistors
			? checksumPinAddress(raw.transistors)
			: undefined,
	};
}

function loadJson(repoRoot: string, rel: string): TapekitDeployAddresses | null {
	const file = path.join(repoRoot, rel);
	if (!existsSync(file)) {
		return null;
	}
	const raw = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
	return parsePins(raw);
}

function bundledPinsForProfile(profile: string): TapekitDeployAddresses | null {
	if (profile === "operator-mainnet-196" || profile === "operator-mainnet-fork") {
		return parsePins(mainnetBundled as Record<string, string>);
	}
	if (profile === "operator-testnet-1952") {
		return parsePins(testnetBundled as Record<string, string>);
	}
	return null;
}

export function resolveTapekitAddressesForProfile(
	profile: string,
	repoRoot: string = defaultRepoRoot(),
): TapekitDeployAddresses | null {
	if (profile === "operator-mainnet-196" || profile === "operator-mainnet-fork") {
		return loadJson(repoRoot, MAINNET_PINS) ?? bundledPinsForProfile(profile);
	}
	if (profile === "operator-testnet-1952") {
		return loadJson(repoRoot, TESTNET_PINS) ?? bundledPinsForProfile(profile);
	}
	return null;
}