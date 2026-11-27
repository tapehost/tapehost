import { describe, expect, it } from "vitest";
import {
	bindingRetryAvailable,
	dewebPublishSnapshotFromWorker,
	normalizeDewebPublishSnapshot,
} from "../../../../../packages/server/src/lib/deweb-publish/snapshot";
import { buildDeploymentTapeAccess } from "../../../../../packages/server/src/lib/deweb-publish/tape-access";

describe("deweb publish snapshot (stage 19)", () => {
	it("normalizes legacy binding keys", () => {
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
				attemptedAt: "2025-01-01T00:00:00.000Z",
			},
		});
		expect(out?.tapeBinding?.bindingStatus).toBe("bound");
		expect(out?.tapeUrlReady).toBe(true);
	});

	it("persists v2 worker payload", () => {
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
				error: "gas",
			},
		});
		expect(snap.networkProfile).toBe("operator-testnet-1952");
		expect(bindingRetryAvailable(snap)).toBe(true);
	});

	it("builds tape access view without exposing secrets", () => {
		const access = buildDeploymentTapeAccess("dep-1", {
			profile: "operator-testnet-1952",
			chainId: 1952,
			container: "0xcc",
			tokenId: "1",
			processor: "0xaa",
			siteRegistry: "0xbb",
			tapeUrlReady: true,
			websitePublished: true,
			tapeBinding: {
				bindingStatus: "bound",
				tapeName: "1.2.0.tape",
			},
		});
		expect(access?.tapeUrl).toContain("1.2.0.tape");
		expect(access).not.toHaveProperty("operatorWalletId");
	});
});