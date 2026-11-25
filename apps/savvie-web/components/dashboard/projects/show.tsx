import type { inferRouterOutputs } from "@trpc/server";
import {
	AlertTriangle,
	ArrowUpDown,
	ExternalLink,
	FolderInput,
	Github,
	Loader2,
	MoreHorizontalIcon,
	PlusIcon,
	Search,
	TrashIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { DateTooltip } from "@/components/shared/date-tooltip";
import { StatusTooltip } from "@/components/shared/status-tooltip";
import { FocusShortcutInput } from "@/components/shared/focus-shortcut-input";
import { TagBadge } from "@/components/shared/tag-badge";
import { TagFilter } from "@/components/shared/tag-filter";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { tapeViewerUrl } from "@/lib/tapekit";
import type { AppRouter } from "@/server/api/root";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { api } from "@/utils/api";
import { useDebounce } from "@/utils/hooks/use-debounce";
import { useSavvieSession } from "@/src/hooks/use-savvie-session";
import { useWalletSavvieSync } from "@/src/providers/wallet-savvie-sync-provider";
import { useWalletFirstCutoverState } from "@/src/hooks/use-wallet-first-cutover";
import { DashboardPageFrame } from "@/components/layouts/dashboard-page-frame";
import { SignedOutDashboard } from "./signed-out-dashboard";
import { ExportProject } from "../project/export-import/export-project";
import { ImportProject } from "../project/export-import/import-project";
import { HandleProject } from "./handle-project";
import { ProjectEnvironment } from "./project-environment";

type CentralizedDeployment =
	inferRouterOutputs<AppRouter>["deployment"]["allCentralized"][number];
type ProjectListItem = inferRouterOutputs<AppRouter>["project"]["all"][number];
type ProjectApplication =
	ProjectListItem["environments"][number]["applications"][number];

const deploymentProjectId = (deployment: CentralizedDeployment): string | null => {
	const app = deployment.application;
	const comp = deployment.compose;
	return (
		app?.environment?.project?.projectId ??
		comp?.environment?.project?.projectId ??
		null
	);
};

const latestDeploymentLink = (
	projectId: string,
	deployment: CentralizedDeployment | undefined,
	isServerless: boolean,
): { href: string; label: string; external: boolean } | null => {
	if (!deployment) return null;

	if (deployment.status === "done" && deployment.dewebPublish?.container) {
		return {
			href: tapeViewerUrl(deployment.dewebPublish.container),
			label: "Open site",
			external: true,
		};
	}

	const title = deployment.title?.trim();
	const label =
		title && title.toLowerCase() !== "deployment" ? title : "View deployment";

	if (isServerless) {
		return {
			href: `/project/${projectId}?tab=deployments`,
			label,
			external: false,
		};
	}

	const app = deployment.application;
	const comp = deployment.compose;
	if (app?.environment) {
		return {
			href: `/project/${app.environment.project.projectId}/environment/${app.environment.environmentId}/services/application/${app.applicationId}?tab=deployments`,
			label,
			external: false,
		};
	}
	if (comp?.environment) {
		return {
			href: `/project/${comp.environment.project.projectId}/environment/${comp.environment.environmentId}/services/compose/${comp.composeId}?tab=deployments`,
			label,
			external: false,
		};
	}

	return { href: `/project/${projectId}`, label, external: false };
};

const applicationRepoLink = (
	app: ProjectApplication | undefined,
): { href: string; label: string } | null => {
	if (!app) return null;
	if (app.sourceType === "github" && app.owner && app.repository) {
		const label = `${app.owner}/${app.repository}`;
		return { label, href: `https://github.com/${app.owner}/${app.repository}` };
	}
	if (app.sourceType === "gitlab" && app.gitlabOwner && app.gitlabRepository) {
		const label = `${app.gitlabOwner}/${app.gitlabRepository}`;
		return {
			label,
			href: `https://gitlab.com/${app.gitlabOwner}/${app.gitlabRepository}`,
		};
	}
	return null;
};

export const ShowProjects = () => {
	const utils = api.useUtils();
	const router = useRouter();
	const { cutover, ready: cutoverReady } = useWalletFirstCutoverState();
	const { isFetched: sessionResolved } = useSavvieSession();
	const { syncState, canFetchUserData } = useWalletSavvieSync();
	const walletFirst = cutoverReady && cutover;
	const guestMode =
		walletFirst && sessionResolved && syncState === "signed_out";
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: isServerless } = api.settings.isServerless.useQuery();
	const { data, isPending } = api.project.all.useQuery(undefined, {
		enabled: walletFirst ? canFetchUserData : !guestMode,
	});
	const { data: auth } = api.user.get.useQuery(undefined, {
		enabled: walletFirst ? canFetchUserData : true,
	});
	const canTransfer = auth?.role === "owner" || auth?.role === "admin";
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { mutateAsync } = api.project.remove.useMutation();
	const { data: availableTags } = api.tag.all.useQuery();
	const projectsQueryEnabled = walletFirst ? canFetchUserData : !guestMode;
	const canReadDeployments = !!permissions?.deployment.read;
	const { data: deployments } = api.deployment.allCentralized.useQuery(
		undefined,
		{
			enabled: projectsQueryEnabled && canReadDeployments,
		},
	);

	const latestDeploymentByProjectId = useMemo(() => {
		const map = new Map<string, CentralizedDeployment>();
		if (!deployments) return map;
		for (const deployment of deployments) {
			const projectId = deploymentProjectId(deployment);
			if (!projectId || map.has(projectId)) continue;
			map.set(projectId, deployment);
		}
		return map;
	}, [deployments]);

	const [searchQuery, setSearchQuery] = useState(
		router.isReady && typeof router.query.q === "string" ? router.query.q : "",
	);
	const debouncedSearchQuery = useDebounce(searchQuery, 500);

	const [sortBy, setSortBy] = useState<string>(() => {
		if (typeof window !== "undefined") {
			return localStorage.getItem("projectsSort") || "createdAt-desc";
		}
		return "createdAt-desc";
	});

	const [selectedTagIds, setSelectedTagIds] = useState<string[]>(() => {
		if (typeof window !== "undefined") {
			const saved = localStorage.getItem("projectsTagFilter");
			return saved ? JSON.parse(saved) : [];
		}
		return [];
	});

	useEffect(() => {
		localStorage.setItem("projectsSort", sortBy);
	}, [sortBy]);

	useEffect(() => {
		localStorage.setItem("projectsTagFilter", JSON.stringify(selectedTagIds));
	}, [selectedTagIds]);

	useEffect(() => {
		if (!availableTags) return;
		const validIds = new Set(availableTags.map((t) => t.tagId));
		setSelectedTagIds((prev) => {
			const filtered = prev.filter((id) => validIds.has(id));
			return filtered.length === prev.length ? prev : filtered;
		});
	}, [availableTags]);

	useEffect(() => {
		if (!router.isReady) return;
		const urlQuery = typeof router.query.q === "string" ? router.query.q : "";
		if (urlQuery !== searchQuery) {
			setSearchQuery(urlQuery);
		}
	}, [router.isReady, router.query.q]);

	useEffect(() => {
		if (!router.isReady) return;
		const urlQuery = typeof router.query.q === "string" ? router.query.q : "";
		if (debouncedSearchQuery === urlQuery) return;

		const newQuery = { ...router.query };
		if (debouncedSearchQuery) {
			newQuery.q = debouncedSearchQuery;
		} else {
			delete newQuery.q;
		}
		router.replace({ pathname: router.pathname, query: newQuery }, undefined, {
			shallow: true,
		});
	}, [debouncedSearchQuery]);

	const filteredProjects = useMemo(() => {
		if (!data) return [];

		let filtered = data.filter(
			(project) =>
				project.name
					.toLowerCase()
					.includes(debouncedSearchQuery.toLowerCase()) ||
				project.description
					?.toLowerCase()
					.includes(debouncedSearchQuery.toLowerCase()),
		);

		// Filter by selected tags (OR logic: show projects with ANY selected tag)
		if (selectedTagIds.length > 0) {
			filtered = filtered.filter((project) =>
				project.projectTags?.some((pt) =>
					selectedTagIds.includes(pt.tag.tagId),
				),
			);
		}

		// Then sort the filtered results
		const [field, direction] = sortBy.split("-");
		return [...filtered].sort((a, b) => {
			let comparison = 0;
			switch (field) {
				case "name":
					comparison = a.name.localeCompare(b.name);
					break;
				case "createdAt":
					comparison =
						new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
					break;
				case "services": {
					const aTotalServices = a.environments.reduce((total, env) => {
						return (
							total +
							(env.applications?.length || 0) +
							(env.libsql?.length || 0) +
							(env.mariadb?.length || 0) +
							(env.mongo?.length || 0) +
							(env.mysql?.length || 0) +
							(env.postgres?.length || 0) +
							(env.redis?.length || 0) +
							(env.compose?.length || 0)
						);
					}, 0);
					const bTotalServices = b.environments.reduce((total, env) => {
						return (
							total +
							(env.applications?.length || 0) +
							(env.libsql?.length || 0) +
							(env.mariadb?.length || 0) +
							(env.mongo?.length || 0) +
							(env.mysql?.length || 0) +
							(env.postgres?.length || 0) +
							(env.redis?.length || 0) +
							(env.compose?.length || 0)
						);
					}, 0);
					comparison = aTotalServices - bTotalServices;
					break;
				}
				default:
					comparison = 0;
			}
			return direction === "asc" ? comparison : -comparison;
		});
	}, [data, debouncedSearchQuery, sortBy, selectedTagIds]);

	if (guestMode) {
		return <SignedOutDashboard />;
	}

	return (
		<>
			<DashboardPageFrame>
				<div className="flex flex-wrap items-center justify-between gap-4">
							<CardHeader className="flex-1 p-0">
								<CardTitle className="text-xl flex flex-row gap-2">
									<FolderInput className="size-6 text-muted-foreground self-center" />
									Projects
								</CardTitle>
								<CardDescription>
									Create and manage your projects
								</CardDescription>
							</CardHeader>
							{permissions?.project.create && (
								<div className="flex gap-2">
									{!isServerless && canTransfer && <ImportProject />}
									{isServerless ? (
										<Button asChild>
											<Link href="/projects/new">
												<PlusIcon className="h-4 w-4" />
												New project
											</Link>
										</Button>
									) : (
										<HandleProject />
									)}
								</div>
							)}
				</div>

				<div className="flex min-h-[60vh] flex-col gap-4 space-y-2 border-t py-8">
							{isPending ? (
								<div className="flex flex-row gap-2 items-center justify-center text-sm text-muted-foreground min-h-[60vh]">
									<span>Loading...</span>
									<Loader2 className="animate-spin size-4" />
								</div>
							) : (
								<>
									<div className="flex max-sm:flex-col gap-4 items-center w-full">
										<div className="flex-1 relative max-sm:w-full">
											<FocusShortcutInput
												placeholder="Filter projects..."
												value={searchQuery}
												onChange={(e) => setSearchQuery(e.target.value)}
												autoComplete="off"
												className="pr-10"
											/>

											<Search className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
										</div>
										<div className="flex items-center gap-2">
											<TagFilter
												tags={
													availableTags?.map((tag) => ({
														id: tag.tagId,
														name: tag.name,
														color: tag.color || undefined,
													})) || []
												}
												selectedTags={selectedTagIds}
												onTagsChange={setSelectedTagIds}
											/>
											<div className="flex items-center gap-2 min-w-48 max-sm:w-full">
												<ArrowUpDown className="size-4 text-muted-foreground" />
												<Select value={sortBy} onValueChange={setSortBy}>
													<SelectTrigger className="w-full">
														<SelectValue placeholder="Sort by..." />
													</SelectTrigger>
													<SelectContent>
														<SelectItem value="name-asc">Name (A-Z)</SelectItem>
														<SelectItem value="name-desc">
															Name (Z-A)
														</SelectItem>
														<SelectItem value="createdAt-desc">
															Newest first
														</SelectItem>
														<SelectItem value="createdAt-asc">
															Oldest first
														</SelectItem>
														<SelectItem value="services-desc">
															Most services
														</SelectItem>
														<SelectItem value="services-asc">
															Least services
														</SelectItem>
													</SelectContent>
												</Select>
											</div>
										</div>
									</div>
									{filteredProjects?.length === 0 && (
										<div className="mt-6 flex h-[50vh] w-full flex-col items-center justify-center space-y-4">
											<FolderInput className="size-8 self-center text-muted-foreground" />
											<span className="text-center font-medium text-muted-foreground">
												No projects found
											</span>
										</div>
									)}
									<div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
										{filteredProjects?.map((project) => {
											const emptyServices = project?.environments
												.map(
													(env) =>
														env.applications.length === 0 &&
														env.compose.length === 0 &&
														env.libsql.length === 0 &&
														env.mariadb.length === 0 &&
														env.mongo.length === 0 &&
														env.mysql.length === 0 &&
														env.postgres.length === 0 &&
														env.redis.length === 0,
												)
												.every(Boolean);

											const accessibleEnvironment =
												project?.environments.find((env) => env.isDefault) ||
												project?.environments?.[0];

											const hasNoEnvironments = !accessibleEnvironment;
											const primaryApplication =
												accessibleEnvironment?.applications?.[0];
											const latestDeployment =
												latestDeploymentByProjectId.get(project.projectId);
											const deploymentLink = latestDeploymentLink(
												project.projectId,
												latestDeployment,
												!!isServerless,
											);
											const repoLink = applicationRepoLink(primaryApplication);
											const centerTitle = !deploymentLink;

											const projectHref = hasNoEnvironments
												? null
												: isServerless
													? `/project/${project.projectId}`
													: `/project/${project.projectId}/environment/${accessibleEnvironment?.environmentId}`;

											return (
												<div key={project.projectId} className="min-w-0">
													<Card className="group relative flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-sm transition-colors hover:bg-muted/40">
														{projectHref ? (
															<Link
																href={projectHref}
																className="absolute inset-0 z-0 rounded-xl"
																aria-label={`Open ${project.name}`}
															/>
														) : null}
														<div className="relative z-10 flex flex-1 flex-col gap-3 p-4 pointer-events-none">
																<div
																	className={cn(
																		"flex justify-between gap-2",
																		centerTitle ? "items-center" : "items-start",
																	)}
																>
																	<div
																		className={cn(
																			"flex min-w-0 flex-1 gap-3",
																			centerTitle && "items-center",
																		)}
																	>
																		<div className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-muted/50 text-sm font-semibold uppercase text-muted-foreground">
																			{project.name.charAt(0)}
																		</div>
																		<div className="min-w-0 space-y-0.5">
																			<p className="truncate font-medium leading-snug text-foreground">
																				{project.name}
																			</p>
																			{deploymentLink ? (
																				deploymentLink.external ? (
																					<a
																						href={deploymentLink.href}
																						target="_blank"
																						rel="noopener noreferrer"
																						className="pointer-events-auto flex max-w-full items-center gap-1 text-sm text-primary hover:underline"
																					>
																						<span className="truncate">
																							{deploymentLink.label}
																						</span>
																						<ExternalLink className="size-3 shrink-0 opacity-70" />
																					</a>
																				) : (
																					<Link
																						href={deploymentLink.href}
																						className="pointer-events-auto block truncate text-sm text-primary hover:underline"
																					>
																						{deploymentLink.label}
																					</Link>
																				)
																			) : null}
																		</div>
																	</div>
																	<div className="pointer-events-auto flex shrink-0 items-center gap-1">
																		{isServerless &&
																		primaryApplication?.applicationStatus ? (
																			<StatusTooltip
																				status={
																					primaryApplication.applicationStatus
																				}
																				className="size-2.5"
																			/>
																		) : null}
																		<DropdownMenu>
																			<DropdownMenuTrigger asChild>
																				<Button
																					variant="ghost"
																					size="icon"
																					className="px-2"
																				>
																					<MoreHorizontalIcon className="size-5" />
																				</Button>
																			</DropdownMenuTrigger>
																			<DropdownMenuContent
																				className="w-[200px] space-y-2 overflow-y-auto max-h-[280px]"
																				onClick={(e) => e.stopPropagation()}
																			>
																				<DropdownMenuLabel className="font-normal">
																					Actions
																				</DropdownMenuLabel>
																				{!isServerless && (
																					<div
																						onClick={(e) => e.stopPropagation()}
																					>
																						<ProjectEnvironment
																							projectId={project.projectId}
																						/>
																					</div>
																				)}
																				<div
																					onClick={(e) => e.stopPropagation()}
																				>
																					<HandleProject
																						projectId={project.projectId}
																					/>
																				</div>
																				<div
																					onClick={(e) => e.stopPropagation()}
																				>
																					{canTransfer && (
																						<ExportProject
																							projectId={project.projectId}
																							environments={
																								project.environments
																							}
																						/>
																					)}
																				</div>

																				<div
																					onClick={(e) => e.stopPropagation()}
																				>
																					{permissions?.project.delete && (
																						<AlertDialog>
																							<AlertDialogTrigger className="w-full">
																								<DropdownMenuItem
																									className="w-full cursor-pointer  space-x-3"
																									onSelect={(e) =>
																										e.preventDefault()
																									}
																								>
																									<TrashIcon className="size-4" />
																									<span>Delete</span>
																								</DropdownMenuItem>
																							</AlertDialogTrigger>
																							<AlertDialogContent>
																								<AlertDialogHeader>
																									<AlertDialogTitle>
																										Are you sure to delete this
																										project?
																									</AlertDialogTitle>
																									{!emptyServices ? (
																										<div className="flex flex-row gap-4 rounded-lg bg-yellow-50 p-2 dark:bg-yellow-950">
																											<AlertTriangle className="text-yellow-600 dark:text-yellow-400" />
																											<span className="text-sm text-yellow-600 dark:text-yellow-400">
																												You have active
																												services, please delete
																												them first
																											</span>
																										</div>
																									) : (
																										<AlertDialogDescription>
																											This action cannot be
																											undone
																										</AlertDialogDescription>
																									)}
																								</AlertDialogHeader>
																								<AlertDialogFooter>
																									<AlertDialogCancel>
																										Cancel
																									</AlertDialogCancel>
																									<AlertDialogAction
																										disabled={!emptyServices}
																										onClick={async () => {
																											await mutateAsync({
																												projectId:
																													project.projectId,
																											})
																												.then(() => {
																													toast.success(
																														"Project deleted successfully",
																													);
																												})
																												.catch(() => {
																													toast.error(
																														"Error deleting this project",
																													);
																												})
																												.finally(() => {
																													utils.project.all.invalidate();
																												});
																										}}
																									>
																										Delete
																									</AlertDialogAction>
																								</AlertDialogFooter>
																							</AlertDialogContent>
																						</AlertDialog>
																					)}
																				</div>
																			</DropdownMenuContent>
																		</DropdownMenu>
																	</div>
																</div>

																{project.projectTags &&
																project.projectTags.length > 0 ? (
																	<div className="flex flex-wrap gap-1.5">
																		{project.projectTags.map((pt) => (
																			<TagBadge
																				key={pt.tag.tagId}
																				name={pt.tag.name}
																				color={pt.tag.color}
																			/>
																		))}
																	</div>
																) : null}

																{hasNoEnvironments ? (
																	<div className="flex items-center gap-2 rounded-lg bg-yellow-50 p-2 dark:bg-yellow-950">
																		<AlertTriangle className="size-4 shrink-0 text-yellow-600 dark:text-yellow-400" />
																		<span className="text-xs text-yellow-600 dark:text-yellow-400">
																			You have access to this project but no
																			environments are available
																		</span>
																	</div>
																) : null}
														</div>

														<div className="relative z-10 flex min-w-0 items-center gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground pointer-events-none">
															{repoLink ? (
																<>
																	<a
																		href={repoLink.href}
																		target="_blank"
																		rel="noopener noreferrer"
																		className="pointer-events-auto flex min-w-0 max-w-[65%] items-center gap-1 text-foreground/80 hover:text-foreground hover:underline"
																	>
																		<Github className="size-3.5 shrink-0" />
																		<span className="truncate font-mono text-[11px]">
																			{repoLink.label}
																		</span>
																	</a>
																	<span className="shrink-0">·</span>
																</>
															) : null}
															<DateTooltip
																date={project.createdAt}
																className="pointer-events-auto min-w-0 truncate text-xs"
															/>
														</div>
													</Card>
												</div>
											);
										})}
									</div>
								</>
							)}
				</div>
			</DashboardPageFrame>
		</>
	);
};
