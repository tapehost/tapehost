import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
	isMainnetForkEnabled,
	listDeploymentNetworks,
	normalizeDeploymentNetworkProfile,
} from "./deployment-networks";

describe("deployment-networks", () => {
	const env = { ...process.env };

	afterEach(() => {
		process.env = { ...env };
	});

	it("hides mainnet fork unless enabled", () => {
		delete process.env.TAPEHOST_ENABLE_MAINNET_FORK;
		expect(
			listDeploymentNetworks().map((n) => n.networkProfile),
		).toEqual(["operator-testnet-1952"]);
	});

	it("lists mainnet fork when enabled", () => {
		process.env.TAPEHOST_ENABLE_MAINNET_FORK = "1";
		expect(
			listDeploymentNetworks().map((n) => n.networkProfile),
		).toContain("operator-mainnet-fork");
	});

	it("normalizes unknown profile to testnet default", () => {
		expect(normalizeDeploymentNetworkProfile("nope")).toBe(
			"operator-testnet-1952",
		);
	});
});