import { describe, expect, it } from "vitest";
import {
	bindingRetryAvailable,
	dewebPublishSnapshotFromWorker,
	normalizeDewebPublishSnapshot,
} from "./snapshot";
import { buildDeploymentTapeAccess } from "./tape-access";

describe("normalizeDewebPublishSnapshot", () => {
	it("maps legacy tapeBinding fields", () => {
		const out = normalizeDewebPublishSnapshot({
			profile: "operator-testnet-1952",
			chainId: 1952,
			container: "0x00000000000000000000000000000000000000cc",
			tokenId: "1",
			processor: "0x00000000000000000000000000000000000000aa",
			siteRegistry: "0x00000000000000000000000000000000000000bb",
			tapeBinding: {
				status: "bound",
				tapeName: "1.2.0.tape",
				domainBinding: "0x00000000000000000000000000000000000000dd",
				bindTxHash: "0xabc",
				paidUntilUnix: 1_700_000_000,
				error: undefined,
				attemptedAt: "2025-01-01T00:00:00.000Z",
			},
		});
		expect(out?.tapeBinding?.bindingStatus).toBe("bound");
		expect(out?.tapeBinding?.domainBindingAddress).toBe(
			"0x00000000000000000000000000000000000000dd",
		);
		expect(out?.tapeBinding?.bindingTransactionHash).toBe("0xabc");
		expect(out?.tapeBinding?.paidUntil).toBe(
			new Date(1_700_000_000 * 1000).toISOString(),
		);
		expect(out?.tapeBinding?.bindingVerifiedAt).toBe(
			"2025-01-01T00:00:00.000Z",
		);
		expect(out?.tapeUrlReady).toBe(true);
	});

	it("loads legacy records without binding metadata", () => {
		const out = normalizeDewebPublishSnapshot({
			profile: "operator-testnet-1952",
			chainId: 1952,
			container: "0x00000000000000000000000000000000000000cc",
			tokenId: "1",
			processor: "0x00000000000000000000000000000000000000aa",
			siteRegistry: "0x00000000000000000000000000000000000000bb",
		});
		expect(out?.tapeBinding).toBeUndefined();
		expect(out?.tapeUrlReady).toBeFalsy();
		expect(out?.websitePublished).toBe(true);
	});

	it("rejects chain mismatch for known network profile", () => {
		expect(() =>
			normalizeDewebPublishSnapshot({
				profile: "operator-testnet-1952",
				chainId: 1,
				container: "0x1",
				tokenId: "1",
				processor: "0x2",
				siteRegistry: "0x3",
			}),
		).toThrow(/chainId/);
	});
});

describe("dewebPublishSnapshotFromWorker", () => {
	it("persists canonical binding fields", () => {
		const snap = dewebPublishSnapshotFromWorker({
			profile: "operator-testnet-1952",
			chainId: 1952,
			container: "0xcc",
			tokenId: "6",
			processor: "0xaa",
			siteRegistry: "0xbb",
			tapeBinding: {
				status: "binding_failed",
				tapeName: "6.2.0.tape",
				domainBinding: "0xdd",
				error: "gas",
			},
			tapeUrlReady: false,
		});
		expect(snap.schemaVersion).toBe(2);
		expect(snap.networkProfile).toBe("operator-testnet-1952");
		expect(snap.tapeBinding?.bindingStatus).toBe("binding_failed");
		expect(snap.tapeUrlReady).toBe(false);
		expect(bindingRetryAvailable(snap)).toBe(true);
	});
});

describe("buildDeploymentTapeAccess", () => {
	it("does not mark local fork as tape-url-ready", () => {
		const access = buildDeploymentTapeAccess("dep-1", {
			profile: "local-fork",
			chainId: 1952,
			container: "0xcc",
			tokenId: "1",
			processor: "0xaa",
			siteRegistry: "0xbb",
			tapeUrlReady: true,
			tapeBinding: {
				bindingStatus: "bound",
				tapeName: "1.2.0.tape",
			},
			websitePublished: true,
		});
		expect(access?.tapeUrlReady).toBe(false);
		expect(access?.tapeUrl).toBeNull();
		expect(access?.containerViewerUrl).toContain("0xcc");
	});

	it("exposes mainnet fork tape URL when bound", () => {
		const access = buildDeploymentTapeAccess("dep-fork", {
			profile: "operator-mainnet-fork",
			chainId: 196,
			container: "0xcc",
			tokenId: "11",
			processor: "0xaa",
			siteRegistry: "0xbb",
			tapeUrlReady: true,
			tapeBinding: {
				bindingStatus: "bound",
				tapeName: "11.2.0.tape",
			},
			websitePublished: true,
		});
		expect(access?.tapeUrlReady).toBe(true);
		expect(access?.tapeUrl).toBe("/11.2.0.tape");
	});

	it("exposes tape URL for public testnet when bound", () => {
		const access = buildDeploymentTapeAccess("dep-1", {
			profile: "operator-testnet-1952",
			chainId: 1952,
			container: "0xcc",
			tokenId: "1",
			processor: "0xaa",
			siteRegistry: "0xbb",
			tapeUrlReady: true,
			tapeBinding: {
				bindingStatus: "bound",
				tapeName: "1.2.0.tape",
				domainBindingAddress: "0xdd",
				bindingTransactionHash: "0xtx",
			},
			websitePublished: true,
		});
		expect(access?.tapeUrl).toContain("1.2.0.tape");
		expect(access?.bindingStatus).toBe("bound");
	});
});