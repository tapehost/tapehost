export type DashboardRoute = {
	path: string;
	title: string;
	section?: string;
};

/** Mirrors Next.js `pages/dashboard/*` for stub migration. */
export const dashboardRoutes: DashboardRoute[] = [
	{ path: "/dashboard/home", title: "Home", section: "Home" },
	{ path: "/dashboard/projects", title: "Projects", section: "Home" },
	{ path: "/dashboard/overview", title: "Overview", section: "Home" },
	{ path: "/dashboard/schedules", title: "Schedules", section: "Home" },
	{ path: "/dashboard/sandboxes", title: "Sandboxes", section: "Home" },
	{ path: "/dashboard/traefik", title: "Traefik File System", section: "Home" },
	{ path: "/dashboard/docker", title: "Docker", section: "Home" },
	{ path: "/dashboard/networks", title: "Networks" },
	{ path: "/dashboard/monitoring", title: "Monitoring" },
	{ path: "/dashboard/deployments", title: "Deployments" },
	{ path: "/dashboard/requests", title: "Requests" },
	{ path: "/dashboard/swarm", title: "Swarm" },
	{ path: "/dashboard/settings/profile", title: "Profile", section: "Settings" },
	{ path: "/dashboard/settings/sessions", title: "Sessions", section: "Settings" },
	{ path: "/dashboard/settings/servers", title: "Remote Servers", section: "Settings" },
	{ path: "/dashboard/settings/users", title: "Users", section: "Settings" },
	{ path: "/dashboard/settings/audit-logs", title: "Audit Logs", section: "Settings" },
	{ path: "/dashboard/settings/ssh-keys", title: "SSH Keys", section: "Settings" },
	{ path: "/dashboard/settings/ai", title: "AI", section: "Settings" },
	{ path: "/dashboard/settings/tags", title: "Tags", section: "Settings" },
	{ path: "/dashboard/settings/git-providers", title: "Git", section: "Settings" },
	{ path: "/dashboard/settings/registry", title: "Registry", section: "Settings" },
	{
		path: "/dashboard/settings/logs-and-metrics",
		title: "Logs & Metrics",
		section: "Settings",
	},
	{ path: "/dashboard/settings/secrets", title: "Secrets", section: "Settings" },
	{ path: "/dashboard/settings/dns", title: "DNS Providers", section: "Settings" },
	{ path: "/dashboard/settings/destinations", title: "S3 Destinations", section: "Settings" },
	{ path: "/dashboard/settings/certificates", title: "Certificates", section: "Settings" },
	{
		path: "/dashboard/settings/notifications",
		title: "Notifications",
		section: "Settings",
	},
	{ path: "/dashboard/settings/billing", title: "Billing", section: "Settings" },
	{ path: "/dashboard/settings/license", title: "License", section: "Settings" },
	{ path: "/dashboard/settings/sso", title: "SSO", section: "Settings" },
	{
		path: "/dashboard/project/:projectId/environment/:environmentId",
		title: "Environment",
	},
	{
		path: "/dashboard/project/:projectId/environment/:environmentId/services/application/:applicationId",
		title: "Application",
	},
];