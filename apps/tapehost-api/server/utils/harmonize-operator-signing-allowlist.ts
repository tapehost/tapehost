import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV } from "@tapehost/server/constants/operator-wallet";

type HarnessContractAddrs = {
	processor?: string;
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
		parsed.opener,
		parsed.siteRegistry,
		parsed.factory,
		parsed.domainBinding,
	].filter((addr): addr is string => Boolean(addr?.trim()));
}

/** Local dev: allow custodied operator to call DeWEB harness contracts only. */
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
	for (const addr of harnessDestinationsFromJson(
		repoRoot,
		"apps/testnet-contracts/config/addresses.testnet.json",
	)) {
		destinations.add(addr);
	}
	if (env.TAPEHOST_ENABLE_MAINNET_FORK?.trim() === "1") {
		for (const addr of harnessDestinationsFromJson(
			repoRoot,
			"config/addresses.mainnet-fork.json",
		)) {
			destinations.add(addr);
		}
	}
	if (!destinations.size) {
		return;
	}
	env[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV] = [...destinations].join(",");
}