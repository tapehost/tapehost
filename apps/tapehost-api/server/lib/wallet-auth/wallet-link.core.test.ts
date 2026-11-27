import { describe, expect, it } from "vitest";
import {
	parseSiweAccountId,
	siweAccountId,
} from "./link-accounts";

describe("wallet link helpers", () => {
	it("builds and parses siwe account ids", () => {
		const id = siweAccountId("0xAbC000000000000000000000000000000000001", 1952);
		expect(id).toBe(
			"0xAbC000000000000000000000000000000000001:1952",
		);
		const parsed = parseSiweAccountId(id);
		expect(parsed?.chainId).toBe(1952);
		expect(parsed?.walletAddress).toBe(
			"0xAbC000000000000000000000000000000000001",
		);
	});

	it("rejects malformed siwe account ids", () => {
		expect(parseSiweAccountId("bad")).toBeNull();
		expect(parseSiweAccountId("0xabc:not-a-number")).toBeNull();
	});
});