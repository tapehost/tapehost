import { afterEach, describe, expect, it } from "vitest";
import {
	CLI_DEPLOY_NETWORK_MAINNET,
	CLI_DEPLOY_NETWORK_TESTNET,
	normalizeCliDeployNetworkProfile,
	resolveDeployNetworkProfile,
} from "./deploy-network";

describe("deploy-network", () => {
	const env = process.env;

	afterEach(() => {
		process.env = { ...env };
	});

	it("normalizes mainnet fork alias", () => {
		expect(normalizeCliDeployNetworkProfile("operator-mainnet-fork")).toBe(
			CLI_DEPLOY_NETWORK_MAINNET,
		);
	});

	it("resolves --prod to mainnet", () => {
		expect(resolveDeployNetworkProfile({ prod: true })).toBe(
			CLI_DEPLOY_NETWORK_MAINNET,
		);
	});

	it("resolves TAPEHOST_DEPLOY_PROD=1 to mainnet", () => {
		process.env.TAPEHOST_DEPLOY_PROD = "1";
		expect(resolveDeployNetworkProfile()).toBe(CLI_DEPLOY_NETWORK_MAINNET);
	});

	it("resolves TAPEHOST_DEPLOY_NETWORK", () => {
		process.env.TAPEHOST_DEPLOY_NETWORK = "operator-mainnet-196";
		expect(resolveDeployNetworkProfile()).toBe(CLI_DEPLOY_NETWORK_MAINNET);
	});

	it("defaults to testnet", () => {
		delete process.env.TAPEHOST_DEPLOY_PROD;
		delete process.env.TAPEHOST_DEPLOY_NETWORK;
		expect(resolveDeployNetworkProfile()).toBe(CLI_DEPLOY_NETWORK_TESTNET);
	});

	it("--prod wins over link default", () => {
		expect(
			resolveDeployNetworkProfile({
				prod: true,
				linkDefaultNetwork: CLI_DEPLOY_NETWORK_TESTNET,
			}),
		).toBe(CLI_DEPLOY_NETWORK_MAINNET);
	});

	it("uses link default when no flag or env", () => {
		expect(
			resolveDeployNetworkProfile({
				linkDefaultNetwork: CLI_DEPLOY_NETWORK_MAINNET,
			}),
		).toBe(CLI_DEPLOY_NETWORK_MAINNET);
	});
});