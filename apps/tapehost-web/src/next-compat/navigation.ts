import { useLocation, useSearchParams } from "react-router-dom";

export { useSearchParams };

export const usePathname = () => {
	const { pathname } = useLocation();
	return pathname;
};

export { useRouter } from "./router";