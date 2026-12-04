import { describe, expect, it } from "vitest";
import {
	listDeploymentNetworks,
	normalizeDeploymentNetworkProfile,
} from "./deployment-networks";

describe("deployment-networks", () => {
	it("lists testnet and mainnet", () => {
		const profiles = listDeploymentNetworks().map((n) => n.networkProfile);
		expect(profiles).toContain("operator-testnet-1952");
		expect(profiles).toContain("operator-mainnet-196");
	});

	it("mainnet option uses chain 196", () => {
		const mainnet = listDeploymentNetworks().find(
			(n) => n.networkProfile === "operator-mainnet-196",
		);
		expect(mainnet?.chainId).toBe(196);
	});

	it("maps legacy mainnet fork alias to 196 profile", () => {
		expect(normalizeDeploymentNetworkProfile("operator-mainnet-fork")).toBe(
			"operator-mainnet-196",
		);
	});
});