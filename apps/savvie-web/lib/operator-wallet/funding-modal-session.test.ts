import { beforeEach, describe, expect, it } from "vitest";
import {
	clearOperatorFundingModalDismissForSession,
	dismissOperatorFundingModalForSession,
	isOperatorFundingModalDismissedForSession,
} from "./funding-modal-session";

describe("funding modal session dismiss", () => {
	beforeEach(() => {
		sessionStorage.clear();
	});

	it("is not dismissed by default", () => {
		expect(isOperatorFundingModalDismissedForSession()).toBe(false);
	});

	it("dismisses once per session storage scope", () => {
		dismissOperatorFundingModalForSession();
		expect(isOperatorFundingModalDismissedForSession()).toBe(true);
		clearOperatorFundingModalDismissForSession();
		expect(isOperatorFundingModalDismissedForSession()).toBe(false);
	});
});