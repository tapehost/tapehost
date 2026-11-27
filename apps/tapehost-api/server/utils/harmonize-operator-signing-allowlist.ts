import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV } from "@tapehost/server/constants/operator-wallet";

type TestnetHarnessAddrs = {
	processor?: string;
	opener?: string;
	siteRegistry?: string;
	factory?: string;
	domainBinding?: string;
};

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
	const addrPath = path.join(
		repoRoot,
		"apps/testnet-contracts/config/addresses.testnet.json",
	);
	if (!existsSync(addrPath)) {
		return;
	}
	let parsed: TestnetHarnessAddrs;
	try {
		parsed = JSON.parse(readFileSync(addrPath, "utf8")) as TestnetHarnessAddrs;
	} catch {
		return;
	}
	const destinations = [
		parsed.processor,
		parsed.opener,
		parsed.siteRegistry,
		parsed.factory,
		parsed.domainBinding,
	].filter((addr): addr is string => Boolean(addr?.trim()));
	if (!destinations.length) {
		return;
	}
	env[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV] = destinations.join(",");
}