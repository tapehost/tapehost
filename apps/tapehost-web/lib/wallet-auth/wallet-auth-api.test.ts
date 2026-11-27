import { afterEach, describe, expect, it, vi } from "vitest";
import {
	WalletAuthApiError,
	requestWalletChallenge,
	requestWalletLinkChallenge,
	verifyWalletAuth,
} from "./wallet-auth-api";

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("wallet-auth-api", () => {
	it("requests a challenge with credentials", async () => {
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			json: async () => ({
				challengeId: "ch_1",
				message: "Sign in",
				chainId: 1952,
				expiresAt: new Date().toISOString(),
			}),
		});
		vi.stubGlobal("fetch", fetchMock);

		const result = await requestWalletChallenge(
			"0x0000000000000000000000000000000000000001",
			1952,
		);

		expect(result.challengeId).toBe("ch_1");
		expect(fetchMock).toHaveBeenCalledWith(
			"/api/auth/wallet/challenge",
			expect.objectContaining({
				method: "POST",
				credentials: "include",
			}),
		);
	});

	it("requests a link challenge with credentials", async () => {
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			json: async () => ({
				challengeId: "ch_link",
				message: "Link wallet",
				chainId: 1952,
				expiresAt: new Date().toISOString(),
			}),
		});
		vi.stubGlobal("fetch", fetchMock);

		await requestWalletLinkChallenge(
			"0x0000000000000000000000000000000000000001",
			1952,
		);

		expect(fetchMock).toHaveBeenCalledWith(
			"/api/auth/wallet/link/challenge",
			expect.objectContaining({ credentials: "include" }),
		);
	});

	it("surfaces verification failures", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue({
				ok: false,
				status: 401,
				statusText: "Unauthorized",
				json: async () => ({ message: "Invalid signature" }),
			}),
		);

		await expect(
			verifyWalletAuth({
				challengeId: "ch_1",
				message: "msg",
				signature: "0x01",
			}),
		).rejects.toEqual(
			expect.objectContaining<Partial<WalletAuthApiError>>({
				message: "Invalid signature",
				status: 401,
			}),
		);
	});
});