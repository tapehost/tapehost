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
	it("fills allowlist from harness pins", () => {
		const env = { NODE_ENV: "development" } as NodeJS.ProcessEnv;
		harmonizeOperatorSigningAllowlist(env, repoRoot);
		expect(env[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV]?.toLowerCase()).toContain(
			"0xfb211b3f1b7df3fdc748d91baba494b8446cb8e0",
		);
	});

	it("merges harness pins with existing allowlist in production", () => {
		const env = {
			NODE_ENV: "production",
			[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV]:
				"0x403966a055ddafa0a6feaf43c2d0eb7d12036e8b",
		} as NodeJS.ProcessEnv;
		harmonizeOperatorSigningAllowlist(env, repoRoot);
		const allowed = (env[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV] ?? "").toLowerCase();
		expect(allowed).toContain("0x403966a055ddafa0a6feaf43c2d0eb7d12036e8b");
		expect(allowed).toContain("0xfb211b3f1b7df3fdc748d91baba494b8446cb8e0");
		expect(allowed).toContain("0xd6efb7adcc9c83dc4924ad56f6a8e4e969b9adb6");
		expect(allowed).toContain("0x8e71fc45ff47e5a7ba1ad2960793ebadd2739d9e");
	});

	it("unions pinned transistors when allowlist env is preset (prod failure mode)", () => {
		const env = {
			NODE_ENV: "production",
			[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV]:
				"0x403966A055ddAfa0A6FeAF43c2d0eb7D12036e8b",
		} as NodeJS.ProcessEnv;
		harmonizeOperatorSigningAllowlist(env, repoRoot);
		const parts = (env[TAPEHOST_OPERATOR_SIGNING_ALLOWED_TO_ENV] ?? "")
			.split(",")
			.map((s) => s.trim());
		expect(parts).toContain(
			"0xfb211b3f1b7df3fdc748d91baba494b8446cb8e0",
		);
		expect(parts.every((addr) => addr === addr.toLowerCase())).toBe(true);
	});
});