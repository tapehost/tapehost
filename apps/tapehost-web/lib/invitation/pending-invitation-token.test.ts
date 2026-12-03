import { afterEach, describe, expect, it } from "vitest";
import {
	clearPendingInvitationToken,
	readPendingInvitationToken,
	savePendingInvitationToken,
} from "./pending-invitation-token";

describe("pending invitation token storage", () => {
	afterEach(() => {
		clearPendingInvitationToken();
	});

	it("round-trips a token", () => {
		savePendingInvitationToken("invite-abc");
		expect(readPendingInvitationToken()).toBe("invite-abc");
	});

	it("clears stored token", () => {
		savePendingInvitationToken("invite-abc");
		clearPendingInvitationToken();
		expect(readPendingInvitationToken()).toBeNull();
	});

	it("ignores empty token on save", () => {
		savePendingInvitationToken("   ");
		expect(readPendingInvitationToken()).toBeNull();
	});
});