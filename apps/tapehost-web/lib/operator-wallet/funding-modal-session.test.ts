import { afterEach, describe, expect, it } from "vitest";
import {
	clearOperatorFundingModalSessionState,
	dismissOperatorFundingModalForSession,
	isOperatorFundingModalDismissedForSession,
	markOperatorFundingSignInPromptShownForSession,
	wasOperatorFundingSignInPromptShownForSession,
} from "./funding-modal-session";

describe("funding modal session dismiss", () => {
	afterEach(() => {
		clearOperatorFundingModalSessionState();
	});

	it("starts un-dismissed and without sign-in prompt", () => {
		expect(isOperatorFundingModalDismissedForSession()).toBe(false);
		expect(wasOperatorFundingSignInPromptShownForSession()).toBe(false);
	});

	it("dismiss sets flags for the session", () => {
		dismissOperatorFundingModalForSession();
		expect(isOperatorFundingModalDismissedForSession()).toBe(true);
		expect(wasOperatorFundingSignInPromptShownForSession()).toBe(true);
	});

	it("clear resets session flags", () => {
		markOperatorFundingSignInPromptShownForSession();
		dismissOperatorFundingModalForSession();
		clearOperatorFundingModalSessionState();
		expect(isOperatorFundingModalDismissedForSession()).toBe(false);
		expect(wasOperatorFundingSignInPromptShownForSession()).toBe(false);
	});
});