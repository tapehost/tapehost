import { describe, expect, it } from "vitest";
import {
	canFetchSavvieUserData,
	resolveWalletSavvieSyncState,
	shouldFlushSavvieClientOnSyncState,
} from "./wallet-sync-state";

describe("resolveWalletSavvieSyncState", () => {
	it("returns aligned when session wallet matches connector", () => {
		expect(
			resolveWalletSavvieSyncState({
				hasSession: true,
				sessionWalletAddress: "0xAbCdEf0000000000000000000000000000000001",
				connectedAddress: "0xabcdef0000000000000000000000000000000001",
			}),
		).toBe("aligned");
	});

	it("returns mismatch when accounts differ", () => {
		expect(
			resolveWalletSavvieSyncState({
				hasSession: true,
				sessionWalletAddress: "0x0000000000000000000000000000000000000001",
				connectedAddress: "0x0000000000000000000000000000000000000002",
			}),
		).toBe("mismatch");
	});

	it("returns session_only when cookie exists but wallet disconnected", () => {
		expect(
			resolveWalletSavvieSyncState({
				hasSession: true,
				sessionWalletAddress: "0x1",
				connectedAddress: null,
			}),
		).toBe("session_only");
	});

	it("defers wallet_only until session query has settled", () => {
		expect(
			resolveWalletSavvieSyncState({
				hasSession: false,
				sessionWalletAddress: null,
				connectedAddress: "0xabc",
				sessionResolved: false,
			}),
		).toBe("session_only");
	});
});

describe("canFetchSavvieUserData", () => {
	it("allows fetch when aligned or session_only", () => {
		expect(canFetchSavvieUserData("aligned")).toBe(true);
		expect(canFetchSavvieUserData("session_only")).toBe(true);
	});

	it("blocks fetch when wallet and session disagree", () => {
		expect(canFetchSavvieUserData("mismatch")).toBe(false);
		expect(canFetchSavvieUserData("wallet_only")).toBe(false);
		expect(canFetchSavvieUserData("signed_out")).toBe(false);
	});
});

describe("shouldFlushSavvieClientOnSyncState", () => {
	it("does not flush while wagmi is still connecting", () => {
		expect(shouldFlushSavvieClientOnSyncState("session_only")).toBe(false);
		expect(shouldFlushSavvieClientOnSyncState("aligned")).toBe(false);
	});

	it("flushes when another wallet could be active", () => {
		expect(shouldFlushSavvieClientOnSyncState("mismatch")).toBe(true);
		expect(shouldFlushSavvieClientOnSyncState("wallet_only")).toBe(true);
		expect(shouldFlushSavvieClientOnSyncState("signed_out")).toBe(false);
	});
});