import { describe, expect, it } from "vitest";
import { formatOkbBalanceWei, isWeiBelowThreshold } from "./balance-display";

describe("operator balance display", () => {
	it("formats wei with bigint-safe path", () => {
		expect(formatOkbBalanceWei("1000000000000000000")).toBe("1");
	});

	it("compares threshold without floats", () => {
		expect(
			isWeiBelowThreshold(
				"9999999999999999",
				"10000000000000000000",
			),
		).toBe(true);
		expect(
			isWeiBelowThreshold(
				"10000000000000000000",
				"10000000000000000000",
			),
		).toBe(false);
	});
});