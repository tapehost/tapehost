import { APIError } from "better-auth/api";

export const parseRequestOrigin = (
	originHeader: string | null | undefined,
): URL => {
	if (!originHeader?.trim()) {
		throw new APIError("BAD_REQUEST", { message: "Origin header is required" });
	}
	try {
		return new URL(originHeader);
	} catch {
		throw new APIError("BAD_REQUEST", { message: "Invalid Origin header" });
	}
};

export const assertOriginAllowed = (
	origin: URL,
	trustedOrigins: string[],
): { domain: string; uri: string } => {
	const originString = origin.origin;
	if (!trustedOrigins.includes(originString)) {
		throw new APIError("FORBIDDEN", {
			message: "Origin is not allowed for wallet authentication",
		});
	}
	const host = origin.host;
	return {
		domain: host,
		uri: originString,
	};
};

export const normalizeSiweDomain = (domain: string): string => {
	const withoutScheme = domain
		.trim()
		.toLowerCase()
		.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
	const pathStart = withoutScheme.indexOf("/");
	return pathStart === -1 ? withoutScheme : withoutScheme.slice(0, pathStart);
};