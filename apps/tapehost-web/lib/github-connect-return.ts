import type { useRouter } from "next/router";

type Router = ReturnType<typeof useRouter>;

/** Remove `github=*` from the URL without putting route params in the query string. */
export const stripGithubInstallQuery = (router: Router) => {
	if (typeof window === "undefined") {
		return;
	}
	const params = new URLSearchParams(window.location.search);
	if (!params.has("github")) {
		return;
	}
	params.delete("github");
	const qs = params.toString();
	const next = qs ? `${router.pathname}?${qs}` : router.pathname;
	void router.replace(next, undefined, { shallow: true });
};