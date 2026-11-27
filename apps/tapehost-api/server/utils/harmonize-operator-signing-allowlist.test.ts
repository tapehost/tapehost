import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV } from "@tapehost/server/constants/operator-wallet";
import { harmonizeOperatorSigningAllowlist } from "./harmonize-operator-signing-allowlist";

const repoRoot = path.join(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
	"..",
	"..",
	"..",
);

describe("harmonizeOperatorSigningAllowlist", () => {
	it("fills allowlist from testnet addresses in dev", () => {
		const env = { NODE_ENV: "development" } as NodeJS.ProcessEnv;
		harmonizeOperatorSigningAllowlist(env, repoRoot);
		expect(env[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV]).toContain(
			"0x062794acf5ba132417173a91e8fb20b737a399cb",
		);
	});
});