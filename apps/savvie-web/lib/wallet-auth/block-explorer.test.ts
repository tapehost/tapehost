import { describe, expect, it } from "vitest";
import { getBlockExplorerAddressUrl } from "./block-explorer";
import { xLayerTestnet } from "./chains";

const sample = "0x1234567890123456789012345678901234567890" as const;

describe("getBlockExplorerAddressUrl", () => {
	it("builds OKLink address URL for X Layer testnet", () => {
		const url = getBlockExplorerAddressUrl(sample, xLayerTestnet.id);
		expect(url).toMatch(/^https:\/\/www\.oklink\.com\/xlayer-test\/address\/0x/i);
	});

	it("returns null for invalid addresses", () => {
		expect(getBlockExplorerAddressUrl("not-an-address", xLayerTestnet.id)).toBeNull();
	});
});