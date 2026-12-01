const storageKey = (userId: string) => `tapehost:notifications-read:${userId}`;

export function getNotificationsReadAt(userId: string): number {
	if (typeof localStorage === "undefined") return 0;
	const raw = localStorage.getItem(storageKey(userId));
	if (!raw) return 0;
	const value = Number(raw);
	return Number.isFinite(value) ? value : 0;
}

export function markNotificationsRead(userId: string, at = Date.now()) {
	if (typeof localStorage === "undefined") return;
	localStorage.setItem(storageKey(userId), String(at));
}