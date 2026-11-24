import { NavLink, Outlet } from "react-router-dom";
import { dashboardRoutes } from "../routes/dashboard-routes";

const navSections = ["Home", "Settings"] as const;

export const DashboardShell = () => {
	const bySection = (section: (typeof navSections)[number]) =>
		dashboardRoutes.filter((r) => r.section === section);

	return (
		<div className="flex min-h-screen">
			<aside className="w-64 shrink-0 border-r border-zinc-800 bg-zinc-900/80 p-4">
				<div className="mb-6 text-lg font-semibold">Savvie</div>
				<p className="mb-4 text-xs text-zinc-500">Vite + Express (stub API)</p>
				{navSections.map((section) => (
					<div key={section} className="mb-4">
						<div className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
							{section}
						</div>
						<nav className="flex flex-col gap-1">
							{bySection(section).map((route) => (
								<NavLink
									key={route.path}
									to={route.path}
									className={({ isActive }) =>
										`rounded-md px-2 py-1.5 text-sm transition-colors ${
											isActive
												? "bg-zinc-800 text-white"
												: "text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-100"
										}`
									}
								>
									{route.title}
								</NavLink>
							))}
						</nav>
					</div>
				))}
				<NavLink
					to="/dashboard/project/stub-env/services/application/stub-app"
					className="mt-2 block rounded-md px-2 py-1.5 text-sm text-amber-400/90 hover:bg-zinc-800"
				>
					→ Sample application
				</NavLink>
			</aside>
			<main className="flex-1 overflow-auto p-6">
				<Outlet />
			</main>
		</div>
	);
};