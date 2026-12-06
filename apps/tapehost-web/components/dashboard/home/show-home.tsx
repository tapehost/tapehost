import { formatDistanceToNow } from "date-fns";
import { ArrowRight, Globe, Rocket, Server } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { DewebPublishLinks } from "@/components/dashboard/deweb/deweb-publish-links";
import { DashboardPageFrame } from "@/components/layouts/dashboard-page-frame";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { DewebPublishSnapshot } from "@/lib/tapekit";
import { deploymentNetworkBadge } from "@/lib/deployment-network-display";
import { useProtectedTapehostUser } from "@/src/hooks/use-protected-tapehost-user";
import { useWalletTapehostSync } from "@/src/providers/wallet-tapehost-sync-provider";
import { api } from "@/utils/api";

type DeploymentStatus =
	| "idle"
	| "running"
	| "done"
	| "error"
	| "queued"
	| "cancelled";

const statusDotClass: Record<string, string> = {
	done: "bg-emerald-500",
	running: "bg-amber-500",
	queued: "bg-sky-500",
	error: "bg-red-500",
	cancelled: "bg-muted-foreground/40",
	idle: "bg-muted-foreground/40",
};

const statusLabel: Record<string, string> = {
	done: "Complete",
	running: "Running",
	queued: "Queued",
	error: "Failed",
	cancelled: "Cancelled",
	idle: "Idle",
};

function getServiceInfo(d: any, isServerless: boolean) {
	const app = d.application;
	const comp = d.compose;
	const serverName: string =
		d.server?.name ?? app?.server?.name ?? comp?.server?.name ?? "Tapehost";
	if (app?.environment?.project && app.environment) {
		return {
			name: app.name as string,
			environment: app.environment.name as string,
			projectName: app.environment.project.name as string,
			serverName,
			href: isServerless
				? `/project/${app.environment.project.projectId}`
				: `/project/${app.environment.project.projectId}/environment/${app.environment.environmentId}/services/application/${app.applicationId}`,
		};
	}
	if (comp?.environment?.project && comp.environment) {
		return {
			name: comp.name as string,
			environment: comp.environment.name as string,
			projectName: comp.environment.project.name as string,
			serverName,
			href: `/project/${comp.environment.project.projectId}/environment/${comp.environment.environmentId}/services/compose/${comp.composeId}`,
		};
	}
	const project = d.project;
	if (project?.projectId) {
		const projectName = project.name as string;
		return {
			name: projectName,
			environment: "",
			projectName,
			serverName,
			href: `/project/${project.projectId}?tab=deployments`,
		};
	}
	return null;
}

function StatCard({
	label,
	value,
	delta,
	href,
}: {
	label: string;
	value: string;
	delta?: string;
	href?: string;
}) {
	const content = (
		<div
			className={`rounded-xl border bg-background p-5 min-h-[140px] flex flex-col justify-between h-full ${
				href ? "transition-colors hover:bg-muted/40 cursor-pointer" : ""
			}`}
		>
			<span className="text-xs uppercase tracking-wider text-muted-foreground">
				{label}
			</span>
			<div className="flex flex-col gap-1">
				<span className="text-3xl font-semibold tracking-tight">{value}</span>
				{delta && (
					<span className="text-xs text-muted-foreground">{delta}</span>
				)}
			</div>
		</div>
	);

	if (href) {
		return (
			<Link href={href} className="block h-full">
				{content}
			</Link>
		);
	}

	return content;
}

function StatusListCard({
	label,
	items,
}: {
	label: string;
	items: { dotClass: string; label: string; count: number }[];
}) {
	return (
		<div className="rounded-xl border bg-background p-5 min-h-[140px] flex flex-col gap-3">
			<span className="text-xs uppercase tracking-wider text-muted-foreground">
				{label}
			</span>
			<ul className="flex flex-col gap-1.5">
				{items.map((item) => (
					<li key={item.label} className="flex items-center gap-2.5 text-sm">
						<span
							className={`size-2 rounded-full shrink-0 ${item.dotClass}`}
							aria-hidden
						/>
						<span className="font-semibold tabular-nums w-8">{item.count}</span>
						<span className="text-muted-foreground">{item.label}</span>
					</li>
				))}
			</ul>
		</div>
	);
}

function LatestPublishCard({
	snapshot,
	deployedAt,
	serviceName,
	projectName,
	deploymentHref,
}: {
	snapshot: DewebPublishSnapshot;
	deployedAt: string;
	serviceName: string;
	projectName: string;
	deploymentHref: string;
}) {
	const publishedLabel = snapshot.publishedAt ?? deployedAt;
	const publishedAgo = formatDistanceToNow(new Date(publishedLabel), {
		addSuffix: true,
	});
	const sameName =
		serviceName.trim().toLowerCase() === projectName.trim().toLowerCase();
	const title = sameName ? projectName : serviceName;

	return (
		<div className="relative overflow-hidden rounded-xl border border-emerald-500/20 bg-gradient-to-br from-background via-background to-emerald-500/10 shadow-sm">
			<div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-emerald-500/10 blur-3xl" />
			<div className="relative flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
				<div className="flex min-w-0 flex-1 items-center gap-3">
					<div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-emerald-500/15 bg-emerald-500/10">
						<Globe className="size-5 text-emerald-600 dark:text-emerald-400" />
					</div>
					<div className="min-w-0 space-y-1">
						<p className="text-xs font-medium text-muted-foreground">
							Latest publish
						</p>
						<Link
							href={deploymentHref}
							className="block truncate text-lg font-semibold tracking-tight hover:underline"
						>
							{title}
						</Link>
						{!sameName ? (
							<p className="truncate text-sm text-muted-foreground">
								{projectName}
							</p>
						) : null}
						<p className="text-xs text-muted-foreground">
							{publishedAgo}
							{" · "}
							{deploymentNetworkBadge(
								snapshot.networkProfile ?? snapshot.profile,
							)}
						</p>
					</div>
				</div>
				<div className="flex flex-col gap-2 sm:shrink-0 sm:items-end">
					<DewebPublishLinks snapshot={snapshot} compact minimal />
					<Link
						href={deploymentHref}
						className="text-center text-xs text-muted-foreground transition-colors hover:text-foreground sm:text-right"
					>
						View project
					</Link>
				</div>
			</div>
		</div>
	);
}

const emptyHomeTotals = {
	projects: 0,
	environments: 0,
	applications: 0,
	compose: 0,
	databases: 0,
	services: 0,
};

const emptyStatusBreakdown = {
	running: 0,
	error: 0,
	idle: 0,
};

export const ShowHome = () => {
	const { canFetchUserData } = useWalletTapehostSync();
	const { data: auth } = useProtectedTapehostUser();
	const { data: isServerless } = api.settings.isServerless.useQuery();
	const { data: homeStats, isPending: homeStatsPending } =
		api.project.homeStats.useQuery(undefined, {
			enabled: canFetchUserData,
		});
	const { data: permissions } = api.user.getPermissions.useQuery(undefined, {
		enabled: canFetchUserData,
	});
	const canReadDeployments =
		canFetchUserData &&
		(!!permissions?.deployment.read || isServerless === true);
	const {
		data: deployments,
		isLoading: deploymentsLoading,
		isError: deploymentsError,
	} = api.deployment.allCentralized.useQuery(undefined, {
		enabled: canReadDeployments,
		refetchInterval: canReadDeployments ? 10000 : false,
	});

	const firstName = canFetchUserData ? auth?.user?.firstName?.trim() : undefined;

	const totals =
		canFetchUserData && homeStats ? homeStats : emptyHomeTotals;
	const statusBreakdown =
		canFetchUserData && homeStats?.status
			? homeStats.status
			: emptyStatusBreakdown;

	const recentDeployments = useMemo(() => {
		if (!canFetchUserData || !deployments) return [];
		return [...deployments]
			.sort(
				(a, b) =>
					new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
			)
			.slice(0, 10);
	}, [canFetchUserData, deployments]);

	const latestPublish = useMemo(() => {
		for (const d of recentDeployments) {
			if (d.status !== "done" || !d.dewebPublish?.container) continue;
			const info = getServiceInfo(d, !!isServerless);
			if (!info) continue;
			return {
				snapshot: d.dewebPublish as DewebPublishSnapshot,
				deployedAt: d.createdAt as string,
				serviceName: info.name,
				projectName: info.projectName,
				deploymentHref: info.href,
			};
		}
		return null;
	}, [recentDeployments, isServerless]);

	const deployStats = useMemo(() => {
		const now = Date.now();
		const weekMs = 7 * 24 * 60 * 60 * 1000;
		const lastStart = now - weekMs;
		const prevStart = now - 2 * weekMs;

		const last: NonNullable<typeof deployments> = [];
		const prev: NonNullable<typeof deployments> = [];
		if (!canFetchUserData) {
			return { value: "0", delta: undefined };
		}
		for (const d of deployments ?? []) {
			const t = new Date(d.createdAt).getTime();
			if (t >= lastStart) last.push(d);
			else if (t >= prevStart) prev.push(d);
		}

		const lastCount = last.length;
		const prevCount = prev.length;
		let delta: string | undefined;
		if (prevCount > 0) {
			const pct = Math.round(((lastCount - prevCount) / prevCount) * 100);
			delta = `${pct >= 0 ? "+" : ""}${pct}% vs prev 7d`;
		}

		return { value: String(lastCount), delta };
	}, [canFetchUserData, deployments]);

	const statsLoading = !canFetchUserData || homeStatsPending;
	const statCardCount = isServerless ? 2 : 4;

	return (
		<DashboardPageFrame className="min-h-[85vh]">
					<div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
						<h1 className="text-3xl font-semibold tracking-tight">
							{firstName ? (
								`Welcome back, ${firstName}`
							) : statsLoading ? (
								<Skeleton className="h-9 w-56 max-w-full" />
							) : (
								"Welcome back"
							)}
						</h1>
						<Button asChild variant="secondary" className="w-fit">
							<Link href="/projects">
								Go to projects
								<ArrowRight className="size-4" />
							</Link>
						</Button>
					</div>

					<div
						className={cn(
							"grid grid-cols-2 gap-4",
							isServerless ? "lg:grid-cols-2" : "lg:grid-cols-4",
						)}
					>
						{statsLoading ? (
							Array.from({ length: statCardCount }, (_, i) => (
								<Skeleton key={i} className="h-[140px] w-full rounded-xl" />
							))
						) : (
							<>
								<div
									className={cn(
										"h-full",
										!isServerless && "order-1 lg:order-none",
									)}
								>
									<StatCard
										label="Projects"
										value={String(totals.projects)}
										delta={
											isServerless
												? undefined
												: `${totals.environments} ${totals.environments === 1 ? "environment" : "environments"}`
										}
										href="/projects"
									/>
								</div>
								{!isServerless && (
									<div className="order-3 h-full lg:order-none">
										<StatCard
											label="Services"
											value={String(totals.services)}
											delta={`${totals.applications} apps · ${totals.compose} compose · ${totals.databases} db`}
										/>
									</div>
								)}
								<div
									className={cn(
										"h-full",
										!isServerless && "order-2 lg:order-none",
									)}
								>
									<StatCard
										label="Deploys / 7d"
										value={deployStats.value}
										delta={deployStats.delta}
									/>
								</div>
								{!isServerless && (
									<div className="order-4 h-full lg:order-none">
										<StatusListCard
										label="Status"
										items={[
											{
												dotClass: "bg-emerald-500",
												label: "running",
												count: statusBreakdown.running,
											},
											{
												dotClass: "bg-red-500",
												label: "errored",
												count: statusBreakdown.error,
											},
											{
												dotClass: "bg-muted-foreground/40",
												label: "idle",
												count: statusBreakdown.idle,
											},
										]}
									/>
									</div>
								)}
							</>
						)}
					</div>

					{latestPublish ? (
						<LatestPublishCard {...latestPublish} />
					) : (
						<div className="flex flex-col gap-4 rounded-xl border border-dashed bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
							<div className="flex items-center gap-3">
								<div className="flex size-11 shrink-0 items-center justify-center rounded-xl border bg-card">
									<Globe className="size-5 text-muted-foreground" />
								</div>
								<div className="space-y-0.5">
									<p className="text-xs font-medium text-muted-foreground">
										Latest publish
									</p>
									<p className="text-sm font-medium">No site published yet</p>
									<p className="text-xs text-muted-foreground">
										Your Tape link appears here after a successful deploy.
									</p>
								</div>
							</div>
							<Button asChild variant="secondary" size="sm" className="w-full sm:w-auto">
								<Link href="/projects">New project</Link>
							</Button>
						</div>
					)}

					<div className="rounded-xl border bg-background">
						<div className="flex items-center justify-between px-5 py-4 border-b">
							<div className="flex items-center gap-2">
								<Rocket className="size-4 text-muted-foreground" />
								<h2 className="text-sm font-semibold">Recent deployments</h2>
							</div>
							{canReadDeployments && !isServerless && (
								<Link
									href="/overview?tab=deployments"
									className="text-xs text-muted-foreground hover:text-foreground transition-colors"
								>
									view all →
								</Link>
							)}
						</div>
						{!canReadDeployments ? (
							<div className="min-h-[400px] flex flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground p-10">
								<Rocket className="size-8 opacity-40" />
								<span>You do not have permission to view deployments.</span>
							</div>
						) : deploymentsLoading ? (
							<div className="min-h-[400px] flex flex-col divide-y p-2">
								{Array.from({ length: 6 }, (_, i) => (
									<div key={i} className="flex items-center gap-4 px-3 py-4">
										<Skeleton className="size-2.5 shrink-0 rounded-full" />
										<div className="flex min-w-0 flex-1 flex-col gap-2">
											<Skeleton className="h-4 w-48 max-w-full" />
											<Skeleton className="h-3 w-32 max-w-full" />
										</div>
									</div>
								))}
							</div>
						) : deploymentsError ? (
							<div className="min-h-[400px] flex flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground p-10">
								<Rocket className="size-8 opacity-40" />
								<span>Could not load deployments.</span>
							</div>
						) : recentDeployments.length === 0 ? (
							<div className="min-h-[400px] flex flex-col items-center justify-center gap-3 text-center text-sm text-muted-foreground p-10">
								<Rocket className="size-8 opacity-40" />
								<span>No deployments yet.</span>
							</div>
						) : (
							<ul className="divide-y">
								{recentDeployments.map((d) => {
									const info = getServiceInfo(d, !!isServerless);
									if (!info) return null;
									const status = (d.status ?? "idle") as DeploymentStatus;
									const sameName =
										info.name.trim().toLowerCase() ===
										info.projectName.trim().toLowerCase();
									const rowTitle = sameName ? info.projectName : info.name;
									return (
										<li key={d.deploymentId}>
											<Link
												href={info.href}
												className="flex items-center gap-4 px-5 py-4 hover:bg-muted/40 transition-colors"
											>
												<span
													className={`size-2 rounded-full shrink-0 ${statusDotClass[status] ?? statusDotClass.idle}`}
													aria-hidden
												/>
												<div className="flex flex-col min-w-0 flex-1">
													<span className="text-sm truncate">{rowTitle}</span>
													{!sameName ? (
														<span className="text-xs text-muted-foreground truncate">
															{info.projectName}
														</span>
													) : null}
												</div>
												{!isServerless && (
													<span className="text-xs text-muted-foreground w-36 hidden lg:flex items-center justify-end gap-1.5 truncate">
														<Server className="size-3 shrink-0" />
														<span className="truncate">{info.serverName}</span>
													</span>
												)}
												<div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
													<span className="text-xs font-medium">
														{statusLabel[status] ?? status}
													</span>
													<span className="text-xs text-muted-foreground whitespace-nowrap">
														{formatDistanceToNow(new Date(d.createdAt), {
															addSuffix: true,
														})}
													</span>
												</div>
											</Link>
										</li>
									);
								})}
							</ul>
						)}
					</div>
		</DashboardPageFrame>
	);
};
