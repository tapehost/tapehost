import { describe, expect, it } from "vitest";
import { shouldShowSpinner } from "./with-spinner";

describe("shouldShowSpinner", () => {
	it("is disabled when enabled is false", () => {
		expect(shouldShowSpinner({ enabled: false })).toBe(false);
	});
});