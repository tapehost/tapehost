import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { getAddress } from "viem";
import { TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV } from "@tapehost/server/constants/operator-wallet";
import mainnetHarnessPins from "../../../../config/addresses.mainnet-fork.json";
import testnetHarnessPins from "../../../../apps/testnet-contracts/config/addresses.testnet.json";

type HarnessContractAddrs = {
	processor?: string;
	transistors?: string;
	opener?: string;
	siteRegistry?: string;
	factory?: string;
	domainBinding?: string;
};

function destinationsFromPins(pins: HarnessContractAddrs): string[] {
	return [
		pins.processor,
		pins.transistors,
		pins.opener,
		pins.siteRegistry,
		pins.factory,
		pins.domainBinding,
	].filter((addr): addr is string => Boolean(addr?.trim()));
}

function harnessDestinationsFromJson(
	repoRoot: string,
	relativePath: string,
): string[] {
	const addrPath = path.join(repoRoot, relativePath);
	if (!existsSync(addrPath)) {
		return [];
	}
	let parsed: HarnessContractAddrs;
	try {
		parsed = JSON.parse(readFileSync(addrPath, "utf8")) as HarnessContractAddrs;
	} catch {
		return [];
	}
	return destinationsFromPins(parsed);
}

function normalizeAllowlistAddress(addr: string): string {
	return getAddress(addr).toLowerCase();
}

/**
 * Union TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO with pinned testnet + mainnet TapeKit
 * contract addresses so operator publish (e.g. transistor mint) is authorized in prod.
 */
export function harmonizeOperatorSigningAllowlist(
	env: NodeJS.ProcessEnv,
	repoRoot: string,
): void {
	const destinations = new Set<string>();
	const existing = env[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV]?.trim();
	if (existing) {
		for (const part of existing.split(",")) {
			const trimmed = part.trim();
			if (!trimmed) {
				continue;
			}
			destinations.add(normalizeAllowlistAddress(trimmed));
		}
	}

	for (const addr of destinationsFromPins(
		testnetHarnessPins as HarnessContractAddrs,
	)) {
		destinations.add(normalizeAllowlistAddress(addr));
	}
	for (const addr of destinationsFromPins(
		mainnetHarnessPins as HarnessContractAddrs,
	)) {
		destinations.add(normalizeAllowlistAddress(addr));
	}
	for (const rel of [
		"apps/testnet-contracts/config/addresses.testnet.json",
		"config/addresses.mainnet-fork.json",
	] as const) {
		for (const addr of harnessDestinationsFromJson(repoRoot, rel)) {
			destinations.add(normalizeAllowlistAddress(addr));
		}
	}

	if (!destinations.size) {
		return;
	}
	env[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV] = [...destinations].join(",");
}