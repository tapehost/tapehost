import { describe, expect, it } from "vitest";
import { safeReturnToPath } from "./safe-return-to";

describe("safeReturnToPath", () => {
	it("returns CLI authorize path from query", () => {
		expect(safeReturnToPath("/cli/login?code=ABCD1234")).toBe(
			"/cli/login?code=ABCD1234",
		);
		expect(safeReturnToPath("/cli/login?code=ABCD1234&auto=1")).toBe(
			"/cli/login?code=ABCD1234&auto=1",
		);
	});

	it("rejects off-origin redirects", () => {
		expect(safeReturnToPath("https://evil.test/phish")).toBe("/home");
		expect(safeReturnToPath("//evil.test/phish")).toBe("/home");
	});

	it("allows invitation return path with query", () => {
		expect(safeReturnToPath("/invitation?token=abc123")).toBe(
			"/invitation?token=abc123",
		);
	});
});