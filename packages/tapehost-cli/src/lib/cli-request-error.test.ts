import { describe, expect, it } from "vitest";
import { TRPCClientError } from "@trpc/client";
import {
	handleProjectAccessError,
	isUnreachableApiError,
} from "./cli-request-error";

describe("isUnreachableApiError", () => {
	it("detects fetch failed from tRPC", () => {
		const cause = new Error("connect ECONNREFUSED 127.0.0.1:4000");
		const err = new TRPCClientError("fetch failed", { cause });
		expect(isUnreachableApiError(err)).toBe(true);
	});

	it("detects plain connection errors", () => {
		const err = new Error("fetch failed", {
			cause: new Error("connect ECONNREFUSED"),
		});
		expect(isUnreachableApiError(err)).toBe(true);
	});

	it("ignores unrelated errors", () => {
		expect(isUnreachableApiError(new Error("Bad Request"))).toBe(false);
	});

	it("handles project access errors", () => {
		expect(
			handleProjectAccessError(
				new Error("You do not have access to this project"),
			),
		).toBe(true);
		expect(handleProjectAccessError(new Error("nope"))).toBe(false);
	});
});