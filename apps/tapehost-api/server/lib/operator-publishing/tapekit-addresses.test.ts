import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getAddress } from "viem";
import { resolveTapekitAddressesForProfile } from "@tapehost/server/lib/operator-publishing/tapekit-addresses";

describe("resolveTapekitAddressesForProfile", () => {
	it("returns bundled testnet pins when repo files are missing (Vercel bundle)", () => {
		const emptyRoot = mkdtempSync(path.join(tmpdir(), "tapehost-no-pins-"));
		const addrs = resolveTapekitAddressesForProfile(
			"operator-testnet-1952",
			emptyRoot,
		);
		expect(addrs?.processor).toMatch(/^0x/i);
		expect(addrs?.opener).toMatch(/^0x/i);
		expect(addrs?.domainBinding).toMatch(/^0x/i);
	});

	it("prefers on-disk pins under TAPEHOST_REPO_ROOT when present", () => {
		const root = mkdtempSync(path.join(tmpdir(), "tapehost-pins-"));
		const relDir = path.join(root, "apps/testnet-contracts/config");
		mkdirSync(relDir, { recursive: true });
		const customProcessor = "0x00000000000000000000000000000000000000aa";
		writeFileSync(
			path.join(relDir, "addresses.testnet.json"),
			JSON.stringify({
				factory: "0x0000000000000000000000000000000000000001",
				opener: "0x0000000000000000000000000000000000000002",
				siteRegistry: "0x0000000000000000000000000000000000000003",
				domainBinding: "0x0000000000000000000000000000000000000004",
				processor: customProcessor,
			}),
		);
		const addrs = resolveTapekitAddressesForProfile(
			"operator-testnet-1952",
			root,
		);
		expect(addrs?.processor).toBe(getAddress(customProcessor));
	});
});