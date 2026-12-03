import type { ReactNode } from "react";
import {
	DeploymentsListSkeleton,
	DeploymentsTableSkeleton,
	HomeDashboardSkeleton,
	OperatorHubSkeleton,
	ProjectsGridSkeleton,
	ProjectDetailSkeleton,
	SettingsSectionSkeleton,
} from "@/components/shared/dashboard-skeletons";

const envServerless =
	import.meta.env.VITE_IS_SERVERLESS === "true" ||
	import.meta.env.VITE_TAPEHOST_RUNTIME === "serverless";

const TABLE_SETTINGS_PATHS = new Set([
	"/users",
	"/audit-logs",
	"/billing",
	"/certificates",
	"/destinations",
	"/dns",
	"/git-providers",
	"/invoices",
	"/license",
	"/logs-and-metrics",
	"/notifications",
	"/profile",
	"/registry",
	"/secrets",
	"/server",
	"/servers",
	"/sessions",
	"/ssh-keys",
	"/tags",
	"/whitelabeling",
	"/ai",
	"/sso",
]);

const LIST_PAGE_PATHS = new Set([
	"/overview",
	"/monitoring",
	"/docker",
	"/traefik",
	"/swarm",
	"/networks",
	"/requests",
	"/schedules",
]);

/** Page-shaped placeholder for the current dashboard route (lazy chunk loading). */
export const DashboardRouteContentSkeleton = ({
	pathname,
}: {
	pathname: string;
}): ReactNode => {
	if (pathname === "/home") {
		return <HomeDashboardSkeleton isServerless={envServerless} />;
	}
	if (pathname === "/projects" || pathname === "/projects/new") {
		return <ProjectsGridSkeleton />;
	}
	if (pathname === "/operator") {
		return <OperatorHubSkeleton />;
	}
	if (pathname === "/deployments" || pathname === "/remote-deployments") {
		return <DeploymentsTableSkeleton />;
	}
	if (pathname.startsWith("/project/")) {
		return <ProjectDetailSkeleton />;
	}
	if (TABLE_SETTINGS_PATHS.has(pathname)) {
		return <SettingsSectionSkeleton columns={pathname === "/users" ? 5 : 4} />;
	}
	if (LIST_PAGE_PATHS.has(pathname)) {
		return <DeploymentsListSkeleton />;
	}

	return <SettingsSectionSkeleton />;
};