import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("isWalletFirstProductLane", () => {
	const env = { ...process.env };

	beforeEach(() => {
		vi.resetModules();
	});

	afterEach(() => {
		process.env = { ...env };
		vi.resetModules();
	});

	const load = async () => import("./wallet-auth");

	it("is off when wallet auth is disabled", async () => {
		process.env.TAPEHOST_WALLET_AUTH_ENABLED = "false";
		const mod = await load();
		expect(mod.isWalletFirstProductLane()).toBe(false);
	});

	it("is on when wallet auth is enabled", async () => {
		process.env.TAPEHOST_WALLET_AUTH_ENABLED = "true";
		const mod = await load();
		expect(mod.isWalletFirstProductLane()).toBe(true);
	});
});