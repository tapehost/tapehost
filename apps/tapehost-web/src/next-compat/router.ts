import { useMemo } from "react";
import {
	useLocation,
	useNavigate,
	useParams,
	useSearchParams,
} from "react-router-dom";

type UrlObject = {
	pathname: string;
	query?: Record<string, string | string[] | undefined>;
};

const toPath = (url: string | UrlObject): string => {
	if (typeof url === "string") return url;
	const pathname = url.pathname;
	if (!url.query) return pathname;
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(url.query)) {
		if (value === undefined) continue;
		if (Array.isArray(value)) {
			for (const entry of value) params.append(key, entry);
		} else {
			params.set(key, value);
		}
	}
	const qs = params.toString();
	return qs ? `${pathname}?${qs}` : pathname;
};

export const useRouter = () => {
	const navigate = useNavigate();
	const location = useLocation();
	const params = useParams();
	const [searchParams] = useSearchParams();

	return useMemo(() => {
		const query: Record<string, string | string[] | undefined> = {
			...params,
		};
		for (const [key, value] of searchParams.entries()) {
			const existing = query[key];
			if (existing === undefined) {
				query[key] = value;
			} else if (Array.isArray(existing)) {
				query[key] = [...existing, value];
			} else {
				query[key] = [existing, value];
			}
		}

		return {
			isReady: true,
			pathname: location.pathname,
			asPath: `${location.pathname}${location.search}`,
			route: location.pathname,
			query,
			push: (
				url: string | UrlObject,
				_as?: string,
				_opts?: { shallow?: boolean },
			) => {
				void navigate(toPath(url));
			},
			replace: (
				url: string | UrlObject,
				_as?: string,
				_opts?: { shallow?: boolean },
			) => {
				void navigate(toPath(url), { replace: true });
			},
			prefetch: async (_url: string) => {
				// Vite SPA has no Next.js route prefetch; lazy chunks load on navigation.
			},
		};
	}, [location.pathname, location.search, navigate, params, searchParams]);
};