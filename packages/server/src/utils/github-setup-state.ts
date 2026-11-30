const RETURN_MARKER = "::return::";

/** Relative in-app paths only (open-redirect safe). */
export const isSafeGithubSetupReturnPath = (path: string) => {
	if (!path.startsWith("/") || path.startsWith("//")) {
		return false;
	}
	if (/^\/https?:/i.test(path)) {
		return false;
	}
	return /^\/[\w\-./?&=%]*$/.test(path) && path.length <= 512;
};

export const buildGithubSetupState = (
	githubId: string,
	returnTo?: string | null,
) => {
	const base = `gh_setup:${githubId}`;
	if (!returnTo || !isSafeGithubSetupReturnPath(returnTo)) {
		return base;
	}
	return `${base}${RETURN_MARKER}${encodeURIComponent(returnTo)}`;
};

export type ParsedGithubSetupState = {
	githubId: string;
	returnTo: string | null;
};

export const parseGithubSetupState = (
	state: string | undefined,
): ParsedGithubSetupState | null => {
	if (!state?.startsWith("gh_setup:")) {
		return null;
	}
	const rest = state.slice("gh_setup:".length);
	const idx = rest.indexOf(RETURN_MARKER);
	if (idx === -1) {
		return { githubId: rest, returnTo: null };
	}
	const githubId = rest.slice(0, idx);
	const decoded = decodeURIComponent(rest.slice(idx + RETURN_MARKER.length));
	const returnTo = isSafeGithubSetupReturnPath(decoded) ? decoded : null;
	return { githubId, returnTo };
};

export const githubSetupRedirectTarget = (opts: {
	basePublicUrl: string;
	serverless: boolean;
	returnTo: string | null;
	outcome: "installed" | "duplicate_installation" | "none";
}) => {
	const base = opts.basePublicUrl.replace(/\/$/, "");
	const appendOutcome = (path: string) => {
		if (opts.outcome === "none") {
			return path;
		}
		const param =
			opts.outcome === "duplicate_installation"
				? "github=duplicate_installation"
				: "github=installed";
		const sep = path.includes("?") ? "&" : "?";
		return `${path}${sep}${param}`;
	};

	if (opts.returnTo && isSafeGithubSetupReturnPath(opts.returnTo)) {
		const path = appendOutcome(opts.returnTo);
		return base ? `${base}${path}` : path;
	}

	const path = opts.serverless ? "/projects/new" : "/git-providers";
	const fallbackQuery =
		opts.outcome === "duplicate_installation"
			? "?github=duplicate_installation"
			: opts.outcome === "installed" && opts.serverless
				? "?github=installed"
				: "";
	return base ? `${base}${path}${fallbackQuery}` : `${path}${fallbackQuery}`;
};