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
			"0x617b11168176b873abaffa94e8b3512b64523e76",
		);
	});

	it("merges mainnet TapeKit pins in dev", () => {
		const env = {
			NODE_ENV: "development",
		} as NodeJS.ProcessEnv;
		harmonizeOperatorSigningAllowlist(env, repoRoot);
		const allowed = env[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV] ?? "";
		expect(allowed).toContain("0x617b11168176b873abaffa94e8b3512b64523e76");
		expect(allowed.toLowerCase()).toContain(
			"0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6",
		);
		expect(allowed.toLowerCase()).toContain(
			"0x8e71fc45ff47e5a7ba1ad2960793ebadd2739d9e",
		);
	});
});