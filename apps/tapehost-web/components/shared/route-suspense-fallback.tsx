import { useLocation } from "react-router-dom";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";
import { DashboardPageFrame } from "@/components/layouts/dashboard-page-frame";
import { AuthPageSkeleton } from "@/components/shared/auth-page-skeleton";
import { DashboardShellSkeleton } from "@/components/shared/dashboard-shell-skeleton";
import { DashboardRouteContentSkeleton } from "@/components/shared/dashboard-route-content-skeleton";
import { PageContentSkeleton } from "@/components/shared/page-content-skeleton";

const AUTH_PATHS = new Set([
	"/login",
	"/register",
	"/invitation",
	"/cli/login",
]);

const isAuthPath = (pathname: string) =>
	AUTH_PATHS.has(pathname) || pathname.startsWith("/cli/login/");

/** Fallback while a lazy page chunk loads — matches real layout chrome when possible. */
export const RouteSuspenseFallback = () => {
	const { pathname } = useLocation();

	if (isAuthPath(pathname)) {
		return <AuthPageSkeleton />;
	}

	if (pathname === "/") {
		return <DashboardShellSkeleton />;
	}

	if (pathname === "/swagger") {
		return (
			<div className="min-h-svh bg-background p-6">
				<PageContentSkeleton />
			</div>
		);
	}

	return (
		<DashboardLayout>
			<DashboardPageFrame className="min-h-[85vh]">
				<DashboardRouteContentSkeleton pathname={pathname} />
			</DashboardPageFrame>
		</DashboardLayout>
	);
};