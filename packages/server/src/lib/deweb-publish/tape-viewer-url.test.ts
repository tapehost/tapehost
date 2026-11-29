import { describe, expect, it } from "vitest";
import {
	tapeViewerLegacyUrlForName,
	tapeViewerUrlForContainer,
	tapeViewerUrlForName,
} from "./tape-viewer-url";

describe("tape-viewer-url", () => {
	it("builds testnet tape name paths under /testnet", () => {
		const snap = {
			profile: "operator-testnet-1952",
			chainId: 1952,
		} as const;
		expect(tapeViewerUrlForName("1.2.344.tape", snap as never)).toBe(
			"/testnet/1.2.344.tape",
		);
		expect(tapeViewerUrlForName("1.2.0.tape", snap as never, "")).toBe(
			"/testnet/1.2.0.tape",
		);
		expect(
			tapeViewerUrlForName("1.2.0.tape", snap as never, "https://tapeout.link"),
		).toBe("https://tapeout.link/testnet/1.2.0.tape");
	});

	it("builds mainnet fork paths at site root", () => {
		const snap = {
			profile: "operator-mainnet-fork",
			chainId: 196,
		} as const;
		expect(tapeViewerUrlForName("11.2.0.tape", snap as never)).toBe(
			"/11.2.0.tape",
		);
	});

	it("builds container paths with network prefix", () => {
		const c = "0x154f0defe0cd733cada0f2e859bda1a26cb05eeb";
		expect(
			tapeViewerUrlForContainer(c, {
				profile: "operator-testnet-1952",
				chainId: 1952,
			} as never),
		).toBe(`/testnet/${c}`);
		expect(
			tapeViewerUrlForContainer(c, {
				profile: "operator-mainnet-fork",
				chainId: 196,
			} as never),
		).toBe(`/${c}`);
	});

	it("keeps legacy harness+hash URLs available", () => {
		const url = tapeViewerLegacyUrlForName("1.2.0.tape", {
			siteRegistry: "0xabc",
		} as never);
		expect(url).toContain("siteRegistry=0xabc");
		expect(url).toContain("#/1.2.0.tape");
	});
});