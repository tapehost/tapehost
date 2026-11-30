const PRIVATE_HOSTS = new Set(["0.0.0.0", "127.0.0.1", "localhost"]);

const isPrivateV4 = (host: string) => {
	const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);
	if (!m) return false;
	const a = Number(m[1]);
	const b = Number(m[2]);
	if (a === 10) return true;
	if (a === 127) return true;
	if (a === 0) return true;
	if (a === 192 && b === 168) return true;
	if (a === 172 && b >= 16 && b <= 31) return true;
	return false;
};

export const getPublicAppUrl = (): string | null => {
	const raw =
		process.env.TAPEHOST_PUBLIC_URL?.trim() ||
		process.env.SITE_URL?.trim() ||
		"";
	if (!raw) {
		return null;
	}
	try {
		const url = new URL(raw);
		return url.origin;
	} catch {
		return null;
	}
};

/** GitHub App manifest webhooks must be reachable from the public Internet. */
export const isGithubWebhookOriginAllowed = (origin: string): boolean => {
	try {
		const { hostname, protocol } = new URL(origin);
		if (PRIVATE_HOSTS.has(hostname) || isPrivateV4(hostname)) {
			return false;
		}
		return protocol === "https:" || protocol === "http:";
	} catch {
		return false;
	}
};

const isPrivateGithubOrigin = (origin: string): boolean => {
	try {
		const { hostname } = new URL(origin);
		return PRIVATE_HOSTS.has(hostname) || isPrivateV4(hostname);
	} catch {
		return false;
	}
};

/** Local dashboard origin: install/link repos works; GitHub cannot deliver webhooks. */
export const isLocalDevGithubPlatformInstallAllowed = (origin: string): boolean =>
	process.env.NODE_ENV !== "production" && isPrivateGithubOrigin(origin);

/** Platform App install / connect (prod needs public URL; dev allows localhost). */
export const isGithubPlatformConnectAllowed = (origin: string): boolean =>
	isGithubWebhookOriginAllowed(origin) ||
	isLocalDevGithubPlatformInstallAllowed(origin);