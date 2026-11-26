const SESSION_DISMISS_KEY = "savvie:operator-funding-modal-dismissed";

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
}

export function clearOperatorFundingModalDismissForSession(): void {
	if (typeof sessionStorage === "undefined") {
		return;
	}
	sessionStorage.removeItem(SESSION_DISMISS_KEY);
}