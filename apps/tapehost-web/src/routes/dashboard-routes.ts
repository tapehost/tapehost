export type DashboardRoute = {
	path: string;
	title: string;
	section?: string;
};

/** Mirrors Next.js `pages/*` for stub migration. */
export const dashboardRoutes: DashboardRoute[] = [
	{ path: "/home", title: "Home", section: "Home" },
	{ path: "/projects", title: "Projects", section: "Home" },
	{ path: "/overview", title: "Overview", section: "Home" },
	{ path: "/schedules", title: "Schedules", section: "Home" },
	{ path: "/sandboxes", title: "Sandboxes", section: "Home" },
	{ path: "/traefik", title: "Traefik File System", section: "Home" },
	{ path: "/docker", title: "Docker", section: "Home" },
	{ path: "/networks", title: "Networks" },
	{ path: "/monitoring", title: "Monitoring" },
	{ path: "/deployments", title: "Deployments" },
	{ path: "/requests", title: "Requests" },
	{ path: "/swarm", title: "Swarm" },
	{ path: "/profile", title: "Profile", section: "Settings" },
	{ path: "/sessions", title: "Sessions", section: "Settings" },
	{ path: "/servers", title: "Remote Servers", section: "Settings" },
	{ path: "/users", title: "Users", section: "Settings" },
	{ path: "/audit-logs", title: "Audit Logs", section: "Settings" },
	{ path: "/ssh-keys", title: "SSH Keys", section: "Settings" },
	{ path: "/ai", title: "AI", section: "Settings" },
	{ path: "/tags", title: "Tags", section: "Settings" },
	{ path: "/git-providers", title: "Git", section: "Settings" },
	{ path: "/registry", title: "Registry", section: "Settings" },
	{
		path: "/logs-and-metrics",
		title: "Logs & Metrics",
		section: "Settings",
	},
	{ path: "/secrets", title: "Secrets", section: "Settings" },
	{ path: "/dns", title: "DNS Providers", section: "Settings" },
	{ path: "/destinations", title: "S3 Destinations", section: "Settings" },
	{ path: "/certificates", title: "Certificates", section: "Settings" },
	{
		path: "/notifications",
		title: "Notifications",
		section: "Settings",
	},
	{ path: "/billing", title: "Billing", section: "Settings" },
	{ path: "/license", title: "License", section: "Settings" },
	{ path: "/sso", title: "SSO", section: "Settings" },
	{
		path: "/project/:projectId/environment/:environmentId",
		title: "Environment",
	},
	{
		path: "/project/:projectId/environment/:environmentId/services/application/:applicationId",
		title: "Application",
	},
];