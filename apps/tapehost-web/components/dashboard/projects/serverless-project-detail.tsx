import { Loader2, PlusIcon } from "lucide-react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import { ShowDeployments } from "@/components/dashboard/application/deployments/show-deployments";
import { ShowEnvironment } from "@/components/dashboard/application/environment/show";
import { ServerlessProjectConfiguration } from "@/components/dashboard/projects/serverless-project-configuration";
import { DashboardPageFrame } from "@/components/layouts/dashboard-page-frame";
import { UpdateApplication } from "@/components/dashboard/application/update-application";
import { DeleteService } from "@/components/dashboard/compose/delete-service";
import { StatusTooltip } from "@/components/shared/status-tooltip";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DeploymentCommitLine } from "@/components/dashboard/application/deployments/deployment-commit-line";
import {
	deploymentCommitInfo,
	githubCommitUrl,
	truncateCommitMessage,
} from "@/lib/deployment-commit";
import { stripGithubInstallQuery } from "@/lib/github-connect-return";
import { api } from "@/utils/api";
import { useWhitelabeling } from "@/utils/hooks/use-whitelabeling";

type ProjectTab = "deployments" | "configuration" | "variables";

const TAB_VALUES: ProjectTab[] = ["deployments", "configuration", "variables"];

const CLI_DEFAULT_PROJECT_DESCRIPTION =
	"Static frontend: deploy from CLI, connect Git later in the dashboard.";
const GITHUB_DEFAULT_PROJECT_DESCRIPTION =
	"Static frontend: build with tapehost-build, publish to TapeOut DeWEB.";

const isHiddenProjectDescription = (description: string | null | undefined) => {
	const text = description?.trim();
	if (!text) {
		return true;
	}
	return (
		text === CLI_DEFAULT_PROJECT_DESCRIPTION ||
		text === GITHUB_DEFAULT_PROJECT_DESCRIPTION ||
		text === "TapeOut circuit package: build artifacts published on-chain."
	);
};

const parseTab = (value: string | string[] | undefined): ProjectTab => {
	const raw = typeof value === "string" ? value : "deployments";
	if (raw === "settings" || raw === "domains") {
		return "deployments";
	}
	return TAB_VALUES.includes(raw as ProjectTab)
		? (raw as ProjectTab)
		: "deployments";
};

export const ServerlessProjectDetail = () => {
	const utils = api.useUtils();
	const router = useRouter();
	const projectId =
		typeof router.query.projectId === "string" ? router.query.projectId : "";
	const tabFromUrl = parseTab(router.query.tab);

	const githubInstallQueryHandled = useRef(false);

	useEffect(() => {
		const gh = router.query.github;
		if (typeof gh !== "string") {
			githubInstallQueryHandled.current = false;
			return;
		}
		if (githubInstallQueryHandled.current) {
			return;
		}
		githubInstallQueryHandled.current = true;

		if (gh === "installed") {
			toast.success("GitHub connected");
			void utils.github.githubProviders.invalidate();
			void utils.github.platformGithub.invalidate();
		} else if (gh === "duplicate_installation") {
			toast.error(
				"That GitHub installation is already linked. Sign in as a different GitHub user, or choose another organization on the install screen.",
			);
		}
		stripGithubInstallQuery(router);
	}, [router, router.pathname, router.query.github, utils]);

	const { data: isServerless } = api.settings.isServerless.useQuery();
	const { data: project, isPending: projectLoading } = api.project.one.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);
	const { data: permissions, isPending: permissionsPending } =
		api.user.getPermissions.useQuery();
	const tab = (() => {
		if (tabFromUrl !== "deployments" || permissions?.deployment.read) {
			if (
				tabFromUrl === "configuration" &&
				!permissions?.service.create
			) {
				return permissions?.deployment.read
					? "deployments"
					: permissions?.envVars.read
						? "variables"
						: "deployments";
			}
			if (tabFromUrl === "variables" && !permissions?.envVars.read) {
				return permissions?.deployment.read
					? "deployments"
					: permissions?.service.create
						? "configuration"
						: "deployments";
			}
			return tabFromUrl;
		}
		return permissions?.envVars.read
			? "variables"
			: permissions?.service.create
				? "configuration"
				: "deployments";
	})();
	const updateApplication = api.application.update.useMutation();
	const updateProject = api.project.update.useMutation();
	const { config: whitelabeling } = useWhitelabeling();
	const appName = whitelabeling?.appName || "Tapehost";

	const defaultEnvironment = useMemo(() => {
		if (!project?.environments?.length) return null;
		return (
			project.environments.find((env) => env.isDefault) ??
			project.environments[0]!
		);
	}, [project]);

	const primaryApplication = defaultEnvironment?.applications?.[0];

	const isProjectCentric =
		isServerless === true &&
		(project?.sourceType === "cli" || project?.sourceType === "github");

	const applicationId = primaryApplication?.applicationId ?? "";

	const { data: application } = api.application.one.useQuery(
		{ applicationId },
		{
			enabled: !!applicationId,
			staleTime: 60_000,
			refetchInterval: false,
		},
	);
	const projectGithubReady = Boolean(
		project?.owner &&
			project?.repository &&
			project?.githubId &&
			project?.branch,
	);
	const { data: projectGithubHead } = api.project.githubHeadCommit.useQuery(
		{ projectId },
		{ enabled: !!projectId && projectGithubReady },
	);
	const { data: deployments } = api.deployment.all.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const { data: projectDeployments } = api.deployment.allByProject.useQuery(
		{ projectId },
		{ enabled: !!projectId && isProjectCentric },
	);

	const headerDeploymentList = isProjectCentric
		? projectDeployments
		: deployments;

	const headerLatestDeployment = useMemo(() => {
		if (!headerDeploymentList?.length) {
			return null;
		}
		return (
			headerDeploymentList.find(
				(d) => d.status === "done" && d.dewebPublish,
			) ??
			headerDeploymentList.find((d) => deploymentCommitInfo(d)) ??
			headerDeploymentList[0]
		);
	}, [headerDeploymentList]);

	const displayHeaderCommit = useMemo(() => {
		if (headerLatestDeployment) {
			const fromDeployment = deploymentCommitInfo(headerLatestDeployment);
			if (fromDeployment) {
				return fromDeployment;
			}
		}
		if (projectGithubHead?.sha) {
			const rawMessage = projectGithubHead.message?.trim() || null;
			return {
				sha: projectGithubHead.sha,
				shortSha:
					projectGithubHead.shortSha?.trim() ||
					projectGithubHead.sha.slice(0, 7),
				message: rawMessage ? truncateCommitMessage(rawMessage) : null,
			};
		}
		return null;
	}, [headerLatestDeployment, projectGithubHead]);

	const displayRepoOwner = isProjectCentric
		? project?.owner
		: application?.owner;
	const displayRepoName = isProjectCentric
		? project?.repository
		: application?.repository;
	const displayBranch = isProjectCentric ? project?.branch : application?.branch;

	const displayHeaderCommitHref = useMemo(() => {
		if (!displayHeaderCommit?.sha) {
			return projectGithubHead?.htmlUrl ?? null;
		}
		if (displayRepoOwner && displayRepoName) {
			return githubCommitUrl(
				displayRepoOwner,
				displayRepoName,
				displayHeaderCommit.sha,
			);
		}
		return projectGithubHead?.htmlUrl ?? null;
	}, [
		displayHeaderCommit,
		displayRepoOwner,
		displayRepoName,
		projectGithubHead,
	]);

	const displayRepoHref =
		projectGithubHead?.repositoryUrl ??
		(displayRepoOwner && displayRepoName
			? `https://github.com/${displayRepoOwner}/${displayRepoName}`
			: null);

	const showProjectDescription = Boolean(
		project?.description && !isHiddenProjectDescription(project.description),
	);

	useEffect(() => {
		if (
			isServerless === false &&
			projectId &&
			defaultEnvironment?.environmentId
		) {
			router.replace(
				`/project/${projectId}/environment/${defaultEnvironment.environmentId}`,
			);
		}
	}, [
		isServerless,
		projectId,
		defaultEnvironment?.environmentId,
		router,
	]);

	const setTab = (next: ProjectTab) => {
		router.push(
			{
				pathname: `/project/${projectId}`,
				query: next === "deployments" ? {} : { tab: next },
			},
			undefined,
			{ shallow: true },
		);
	};

	if (!projectId || projectLoading || isServerless === undefined) {
		return (
			<div className="flex min-h-[50vh] items-center justify-center">
				<Loader2 className="size-6 animate-spin text-muted-foreground" />
			</div>
		);
	}

	if (!project) {
		return (
			<div className="px-6 py-10 text-sm text-muted-foreground">
				Project not found or you do not have access.
			</div>
		);
	}

	if (isProjectCentric) {
		return (
			<div className="flex w-full flex-col gap-4">
				<Head>
					<title>
						{project.name} | {appName}
					</title>
				</Head>
				<DashboardPageFrame>
					<CardHeader className="flex w-full min-w-0 flex-row items-center justify-between p-0">
						<div className="flex min-w-0 flex-1 flex-col gap-1">
							<CardTitle className="flex min-w-0 items-center gap-2 text-xl">
								<StatusTooltip status={project.deployStatus} />
								<span className="truncate" title={project.name}>
									{project.name}
								</span>
							</CardTitle>
							{showProjectDescription ? (
								<CardDescription>{project.description}</CardDescription>
							) : null}
							{project.sourceType === "cli" &&
							!project.owner &&
							!project.repository ? (
								<div className="flex flex-col gap-2 text-sm text-muted-foreground">
									<span className="font-medium text-foreground">
										Source:{" "}
										<code className="text-xs">tapehost deploy</code>
									</span>
								</div>
							) : project.owner && project.repository ? (
								<div className="flex flex-col gap-2 text-sm text-muted-foreground">
									{displayRepoHref ? (
										<a
											href={displayRepoHref}
											target="_blank"
											rel="noreferrer"
											className="w-fit font-medium text-foreground hover:underline"
										>
											{project.owner}/{project.repository}
											{displayBranch ? ` · ${displayBranch}` : ""}
										</a>
									) : (
										<span className="w-fit font-medium text-foreground">
											{project.owner}/{project.repository}
											{displayBranch ? ` · ${displayBranch}` : ""}
										</span>
									)}
									{displayHeaderCommit ? (
										<DeploymentCommitLine
											shortSha={displayHeaderCommit.shortSha}
											message={displayHeaderCommit.message}
											commitHref={displayHeaderCommitHref}
										/>
									) : null}
								</div>
							) : displayHeaderCommit ? (
								<div className="flex flex-col gap-2 text-sm text-muted-foreground">
									<DeploymentCommitLine
										shortSha={displayHeaderCommit.shortSha}
										message={displayHeaderCommit.message}
										commitHref={displayHeaderCommitHref}
									/>
								</div>
							) : null}
						</div>
						<div className="flex shrink-0 flex-row flex-wrap items-center gap-3">
							{permissions?.service.create &&
							project.sourceType === "cli" &&
							!project.owner &&
							!project.repository ? (
								<Button asChild variant="outline" size="sm">
									<Link
										href={`/project/${projectId}?tab=configuration`}
									>
										Connect Git repository
									</Link>
								</Button>
							) : null}
							{permissions?.service.create &&
							project.owner &&
							project.repository ? (
								<div className="flex items-center gap-2 rounded-lg border bg-muted/20 px-3 py-1.5">
									<Label
										htmlFor={`auto-deploy-project-${projectId}`}
										className="text-sm font-normal text-muted-foreground"
									>
										Auto deploy
									</Label>
									<Switch
										id={`auto-deploy-project-${projectId}`}
										aria-label="Toggle auto deploy"
										checked={project.autoDeploy ?? false}
										disabled={updateProject.isPending}
										onCheckedChange={async (enabled) => {
											try {
												await updateProject.mutateAsync({
													projectId,
													autoDeploy: enabled,
												});
												toast.success("Auto deploy updated");
												await utils.project.one.invalidate({ projectId });
											} catch {
												toast.error("Error updating auto deploy");
											}
										}}
									/>
								</div>
							) : null}
						</div>
					</CardHeader>
					<CardContent className="space-y-2 border-t p-0 py-8">
						<Tabs
							value={tab}
							className="w-full"
							onValueChange={(value) => setTab(value as ProjectTab)}
						>
							<TabsList className="flex justify-start gap-6 overflow-auto max-md:gap-3">
								{permissions?.deployment.read && (
									<TabsTrigger value="deployments">Deployments</TabsTrigger>
								)}
								{permissions?.service.create && (
									<TabsTrigger value="configuration">Configuration</TabsTrigger>
								)}
								{permissions?.envVars.read && (
									<TabsTrigger value="variables">Variables</TabsTrigger>
								)}
							</TabsList>
							{permissions?.deployment.read && (
								<TabsContent value="deployments" className="pt-4">
									<ShowDeployments
										id={projectId}
										type="project"
										staticBuild={project.buildType === "static"}
										gitHubRepository={
											project.owner && project.repository
												? {
														owner: project.owner,
														repository: project.repository,
													}
												: null
										}
									/>
								</TabsContent>
							)}
							{permissions?.service.create && (
								<TabsContent value="configuration" className="pt-4">
									<ServerlessProjectConfiguration
										projectId={projectId}
										onDeployed={() => setTab("deployments")}
									/>
								</TabsContent>
							)}
							{permissions?.envVars.read && tab === "variables" && (
								<TabsContent value="variables" className="pt-4">
									<p className="text-sm text-muted-foreground">
										Project env vars: edit on the Configuration tab after Git
										is connected, or use{" "}
										<code className="text-xs">project.update</code> via API.
									</p>
								</TabsContent>
							)}
						</Tabs>
					</CardContent>
				</DashboardPageFrame>
			</div>
		);
	}

	return (
		<div className="flex w-full flex-col gap-4">
			<Head>
				<title>
					{project.name} | {appName}
				</title>
			</Head>
			{!primaryApplication ? (
				<Card>
					<CardHeader>
						<CardTitle>{project.name}</CardTitle>
						<CardDescription>
							No deployment is wired to this project yet.
						</CardDescription>
					</CardHeader>
					<CardContent>
						<Button asChild>
							<Link href="/projects/new">
								<PlusIcon className="mr-2 size-4" />
								Import from GitHub
							</Link>
						</Button>
					</CardContent>
				</Card>
			) : (
				<DashboardPageFrame>
					<CardHeader className="flex w-full min-w-0 flex-row items-center justify-between p-0">
							<div className="flex min-w-0 flex-1 flex-col gap-1">
								<CardTitle className="flex min-w-0 items-center gap-2 text-xl">
									<StatusTooltip status={application?.applicationStatus} />
									<span className="truncate" title={project.name}>
										{project.name}
									</span>
								</CardTitle>
								{showProjectDescription ? (
									<CardDescription>{project.description}</CardDescription>
								) : null}
								{application?.sourceType === "cli" &&
								!application?.owner &&
								!application?.repository ? (
									<div className="flex flex-col gap-2 text-sm text-muted-foreground">
										<span className="font-medium text-foreground">
											Source: <code className="text-xs">tapehost deploy</code>
										</span>
										{permissions?.service.create ? (
											<Button
												asChild
												variant="outline"
												size="sm"
												className="w-fit"
											>
												<Link
													href={`/project/${projectId}?tab=configuration`}
												>
													Connect Git repository
												</Link>
											</Button>
										) : null}
									</div>
								) : application?.owner && application.repository ? (
									<div className="flex flex-col gap-2 text-sm text-muted-foreground">
										{displayRepoHref ? (
											<a
												href={displayRepoHref}
												target="_blank"
												rel="noreferrer"
												className="w-fit font-medium text-foreground hover:underline"
											>
												{application.owner}/{application.repository}
												{displayBranch ? ` · ${displayBranch}` : ""}
											</a>
										) : (
											<span className="w-fit font-medium text-foreground">
												{application.owner}/{application.repository}
												{displayBranch ? ` · ${displayBranch}` : ""}
											</span>
										)}
										{displayHeaderCommit ? (
											<DeploymentCommitLine
												shortSha={displayHeaderCommit.shortSha}
												message={displayHeaderCommit.message}
												commitHref={displayHeaderCommitHref}
											/>
										) : null}
									</div>
								) : displayHeaderCommit ? (
									<div className="flex flex-col gap-2 text-sm text-muted-foreground">
										<DeploymentCommitLine
											shortSha={displayHeaderCommit.shortSha}
											message={displayHeaderCommit.message}
											commitHref={displayHeaderCommitHref}
										/>
									</div>
								) : null}
							</div>
							<div className="flex shrink-0 flex-row flex-wrap items-center gap-3">
								{permissions?.service.create ? (
									<div className="flex items-center gap-2 rounded-lg border bg-muted/20 px-3 py-1.5">
										<Label
											htmlFor={`auto-deploy-${applicationId}`}
											className="text-sm font-normal text-muted-foreground"
										>
											Auto deploy
										</Label>
										<Switch
											id={`auto-deploy-${applicationId}`}
											aria-label="Toggle auto deploy"
											checked={application?.autoDeploy ?? false}
											disabled={updateApplication.isPending}
											onCheckedChange={async (enabled) => {
												try {
													await updateApplication.mutateAsync({
														applicationId,
														autoDeploy: enabled,
													});
													toast.success("Auto deploy updated");
													await utils.application.one.invalidate({
														applicationId,
													});
												} catch {
													toast.error("Error updating auto deploy");
												}
											}}
										/>
									</div>
								) : null}
								{permissions?.service.create && (
									<UpdateApplication applicationId={applicationId} />
								)}
								{permissions?.service.delete && (
									<DeleteService id={applicationId} type="application" />
								)}
							</div>
					</CardHeader>
					<CardContent className="space-y-2 border-t p-0 py-8">
							{permissionsPending ? (
								<div className="flex justify-center py-16">
									<Loader2 className="size-6 animate-spin text-muted-foreground" />
								</div>
							) : (
							<Tabs
								value={tab}
								className="w-full"
								onValueChange={(value) => setTab(value as ProjectTab)}
							>
								<TabsList className="flex justify-start gap-6 overflow-auto max-md:gap-3">
									{permissions?.deployment.read && (
										<TabsTrigger value="deployments">Deployments</TabsTrigger>
									)}
									{permissions?.service.create && (
										<TabsTrigger value="configuration">
											Configuration
										</TabsTrigger>
									)}
									{permissions?.envVars.read && (
										<TabsTrigger value="variables">Variables</TabsTrigger>
									)}
								</TabsList>

								{permissions?.deployment.read && (
									<TabsContent value="deployments" className="pt-4">
										<ShowDeployments
											id={applicationId}
											type="application"
											gitHubRepository={
												application?.owner && application?.repository
													? {
															owner: application.owner,
															repository: application.repository,
														}
													: null
											}
										/>
									</TabsContent>
								)}
								{permissions?.service.create && (
									<TabsContent value="configuration" className="pt-4">
										<ServerlessProjectConfiguration
											projectId={projectId}
											onDeployed={() => setTab("deployments")}
										/>
									</TabsContent>
								)}
								{permissions?.envVars.read && (
									<TabsContent value="variables" className="pt-4">
										<ShowEnvironment applicationId={applicationId} />
									</TabsContent>
								)}
							</Tabs>
							)}
					</CardContent>
				</DashboardPageFrame>
			)}
		</div>
	);
};