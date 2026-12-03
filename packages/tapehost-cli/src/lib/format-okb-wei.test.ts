import { describe, expect, it } from "vitest";
import { formatOkbWei } from "./format-okb-wei";

describe("formatOkbWei", () => {
	it("formats whole OKB", () => {
		expect(formatOkbWei("1000000000000000000")).toBe("1");
	});
	it("formats fractional OKB", () => {
		expect(formatOkbWei("1500000000000000000")).toBe("1.5");
	});
	it("formats small amounts", () => {
		expect(formatOkbWei("500000000000000000")).toBe("0.5");
	});
});