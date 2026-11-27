export type TapehostAuthMethod = "email" | "google" | "github" | "wallet";

const STORAGE_KEY = "tapehost.lastAuthMethod";

const canUseLocalStorage = (): boolean =>
	typeof window !== "undefined" &&
	typeof window.localStorage?.getItem === "function";

export const readLastAuthMethod = (): TapehostAuthMethod | null => {
	if (!canUseLocalStorage()) return null;
	let value: string | null = null;
	try {
		value = window.localStorage.getItem(STORAGE_KEY);
	} catch {
		return null;
	}
	if (
		value === "email" ||
		value === "google" ||
		value === "github" ||
		value === "wallet"
	) {
		return value;
	}
	return null;
};

export const writeLastAuthMethod = (method: TapehostAuthMethod) => {
	if (!canUseLocalStorage()) return;
	try {
		window.localStorage.setItem(STORAGE_KEY, method);
	} catch {
		// Storage blocked (private mode, iframe, or broken polyfills).
	}
};