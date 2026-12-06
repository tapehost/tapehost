import { describe, expect, it } from "vitest";
import {
	networkProfilesForAutoDeployNetworks,
	resolveAutoDeployNetworks,
} from "./auto-deploy-target";

describe("auto-deploy-target", () => {
	it("resolves legacy autoDeployTarget", () => {
		expect(
			resolveAutoDeployNetworks({ autoDeployTarget: "mainnet" }),
		).toEqual({ autoDeployTestnet: false, autoDeployMainnet: true });
		expect(resolveAutoDeployNetworks({ autoDeployTarget: "both" })).toEqual({
			autoDeployTestnet: true,
			autoDeployMainnet: true,
		});
	});

	it("maps toggles to network profiles", () => {
		expect(
			networkProfilesForAutoDeployNetworks({
				autoDeployTestnet: true,
				autoDeployMainnet: false,
			}),
		).toEqual(["operator-testnet-1952"]);
		expect(
			networkProfilesForAutoDeployNetworks({
				autoDeployTestnet: true,
				autoDeployMainnet: true,
			}),
		).toEqual(["operator-testnet-1952", "operator-mainnet-196"]);
		expect(
			networkProfilesForAutoDeployNetworks({
				autoDeployTestnet: false,
				autoDeployMainnet: true,
			}),
		).toEqual(["operator-mainnet-196"]);
	});
});