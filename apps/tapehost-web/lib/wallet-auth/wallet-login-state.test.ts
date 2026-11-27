import { describe, expect, it } from "vitest";
import {
	isTapehostAuthenticated,
	isSupportedAuthChain,
	isUserRejectedSignError,
} from "./wallet-login-state";

describe("wallet-login-state", () => {
	it("allows only configured chain IDs", () => {
		expect(isSupportedAuthChain(1952, [1952, 196])).toBe(true);
		expect(isSupportedAuthChain(1, [1952, 196])).toBe(false);
		expect(isSupportedAuthChain(undefined, [1952])).toBe(false);
	});

	it("does not treat wallet connection as authenticated session", () => {
		expect(isTapehostAuthenticated(false)).toBe(false);
		expect(isTapehostAuthenticated(true)).toBe(true);
	});

	it("detects rejected wallet signatures", () => {
		expect(isUserRejectedSignError({ code: 4001 })).toBe(true);
		expect(
			isUserRejectedSignError({ name: "UserRejectedRequestError" }),
		).toBe(true);
		expect(
			isUserRejectedSignError(new Error("User rejected the request")),
		).toBe(true);
		expect(isUserRejectedSignError(new Error("network down"))).toBe(false);
	});
});