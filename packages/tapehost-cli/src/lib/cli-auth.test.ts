import { describe, expect, it } from "vitest";
import { isNotSignedInError, NotSignedInError } from "./cli-auth";

describe("NotSignedInError", () => {
	it("is recognized by isNotSignedInError", () => {
		expect(isNotSignedInError(new NotSignedInError())).toBe(true);
		expect(isNotSignedInError(new Error("other"))).toBe(false);
	});

	it("uses a stable message", () => {
		expect(new NotSignedInError().message).toBe("Not signed in.");
	});
});