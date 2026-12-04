import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV } from "@tapehost/server/constants/operator-wallet";

type HarnessContractAddrs = {
	processor?: string;
	transistors?: string;
	opener?: string;
	siteRegistry?: string;
	factory?: string;
	domainBinding?: string;
};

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
	return [
		parsed.processor,
		parsed.transistors,
		parsed.opener,
		parsed.siteRegistry,
		parsed.factory,
		parsed.domainBinding,
	].filter((addr): addr is string => Boolean(addr?.trim()));
}

/**
 * When unset, merge testnet harness + mainnet TapeKit pins (local dev only).
 * Production must set TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO explicitly.
 */
export function harmonizeOperatorSigningAllowlist(
	env: NodeJS.ProcessEnv,
	repoRoot: string,
): void {
	if (env[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV]?.trim()) {
		return;
	}
	if (env.NODE_ENV === "production") {
		return;
	}
	const destinations = new Set<string>();
	for (const rel of [
		"apps/testnet-contracts/config/addresses.testnet.json",
		"config/addresses.mainnet-fork.json",
	] as const) {
		for (const addr of harnessDestinationsFromJson(repoRoot, rel)) {
			destinations.add(addr.toLowerCase());
		}
	}
	if (!destinations.size) {
		return;
	}
	env[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV] = [...destinations].join(",");
}