import { useMemo } from "react";
import {
	useLocation,
	useNavigate,
	useSearchParams as useRouterSearchParams,
} from "react-router-dom";

/** Next App Router returns a `URLSearchParams`-like object, not React Router’s tuple. */
export function useSearchParams() {
	const [searchParams] = useRouterSearchParams();
	return searchParams;
}

export const usePathname = () => {
	const { pathname } = useLocation();
	return pathname;
};

/** App Router–style API used by Studio (and keyboard nav). */
export const useRouter = () => {
	const navigate = useNavigate();
	return useMemo(
		() => ({
			push: (href: string, _options?: { scroll?: boolean }) => {
				void navigate(href);
			},
			replace: (href: string, _options?: { scroll?: boolean }) => {
				void navigate(href, { replace: true });
			},
			refresh: () => {
				window.location.reload();
			},
			back: () => navigate(-1),
			forward: () => navigate(1),
			prefetch: async (_href: string) => {},
		}),
		[navigate],
	);
};