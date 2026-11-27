import { Navigate, useLocation } from "react-router-dom";

/** GitHub App setup and email links still use `/dashboard/...` (Next.js); Vite uses flat paths. */
export const DashboardLegacyRedirect = () => {
	const location = useLocation();
	const stripped = location.pathname.replace(/^\/dashboard/, "") || "/";
	return (
		<Navigate
			to={{ pathname: stripped, search: location.search, hash: location.hash }}
			replace
		/>
	);
};