import { describe, expect, it } from "vitest";
import {
	canFetchTapehostUserData,
	resolveWalletTapehostSyncState,
	shouldFlushTapehostClientOnSyncState,
} from "./wallet-sync-state";

describe("resolveWalletTapehostSyncState", () => {
	it("returns aligned when session wallet matches connector", () => {
		expect(
			resolveWalletTapehostSyncState({
				hasSession: true,
				sessionWalletAddress: "0xAbCdEf0000000000000000000000000000000001",
				connectedAddress: "0xabcdef0000000000000000000000000000000001",
			}),
		).toBe("aligned");
	});

	it("returns mismatch when accounts differ", () => {
		expect(
			resolveWalletTapehostSyncState({
				hasSession: true,
				sessionWalletAddress: "0x0000000000000000000000000000000000000001",
				connectedAddress: "0x0000000000000000000000000000000000000002",
			}),
		).toBe("mismatch");
	});

	it("returns session_only when cookie exists but wallet disconnected", () => {
		expect(
			resolveWalletTapehostSyncState({
				hasSession: true,
				sessionWalletAddress: "0x1",
				connectedAddress: null,
			}),
		).toBe("session_only");
	});

	it("defers wallet_only until session query has settled", () => {
		expect(
			resolveWalletTapehostSyncState({
				hasSession: false,
				sessionWalletAddress: null,
				connectedAddress: "0xabc",
				sessionResolved: false,
			}),
		).toBe("session_only");
	});
});

describe("canFetchTapehostUserData", () => {
	it("allows fetch when aligned or session_only", () => {
		expect(canFetchTapehostUserData("aligned")).toBe(true);
		expect(canFetchTapehostUserData("session_only")).toBe(true);
	});

	it("blocks fetch when wallet and session disagree", () => {
		expect(canFetchTapehostUserData("mismatch")).toBe(false);
		expect(canFetchTapehostUserData("wallet_only")).toBe(false);
		expect(canFetchTapehostUserData("signed_out")).toBe(false);
	});

	it("blocks fetch until getSession has settled", () => {
		expect(canFetchTapehostUserData("session_only", false)).toBe(false);
		expect(canFetchTapehostUserData("aligned", false)).toBe(false);
	});
});

describe("shouldFlushTapehostClientOnSyncState", () => {
	it("does not flush while wagmi is still connecting", () => {
		expect(shouldFlushTapehostClientOnSyncState("session_only")).toBe(false);
		expect(shouldFlushTapehostClientOnSyncState("aligned")).toBe(false);
	});

	it("flushes on session/wallet mismatch", () => {
		expect(shouldFlushTapehostClientOnSyncState("mismatch")).toBe(true);
		expect(shouldFlushTapehostClientOnSyncState("wallet_only")).toBe(false);
		expect(shouldFlushTapehostClientOnSyncState("signed_out")).toBe(false);
	});
});