const SESSION_DISMISS_KEY = "tapehost:operator-funding-modal-dismissed";
const SESSION_SIGNIN_PROMPT_KEY =
	"tapehost:operator-funding-modal-signin-prompted";

export function isOperatorFundingModalDismissedForSession(): boolean {
	if (typeof sessionStorage === "undefined") {
		return false;
	}
	return sessionStorage.getItem(SESSION_DISMISS_KEY) === "1";
}

export function dismissOperatorFundingModalForSession(): void {
	if (typeof sessionStorage === "undefined") {
		return;
	}
	sessionStorage.setItem(SESSION_DISMISS_KEY, "1");
	markOperatorFundingSignInPromptShownForSession();
}

export function wasOperatorFundingSignInPromptShownForSession(): boolean {
	if (typeof sessionStorage === "undefined") {
		return false;
	}
	return sessionStorage.getItem(SESSION_SIGNIN_PROMPT_KEY) === "1";
}

export function markOperatorFundingSignInPromptShownForSession(): void {
	if (typeof sessionStorage === "undefined") {
		return;
	}
	sessionStorage.setItem(SESSION_SIGNIN_PROMPT_KEY, "1");
}

export function clearOperatorFundingModalSessionState(): void {
	if (typeof sessionStorage === "undefined") {
		return;
	}
	sessionStorage.removeItem(SESSION_DISMISS_KEY);
	sessionStorage.removeItem(SESSION_SIGNIN_PROMPT_KEY);
}

/** @deprecated use clearOperatorFundingModalSessionState */
export function clearOperatorFundingModalDismissForSession(): void {
	clearOperatorFundingModalSessionState();
}