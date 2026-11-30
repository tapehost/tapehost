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

	const applicationId = primaryApplication?.applicationId ?? "";

	const { data: application } = api.application.one.useQuery(
		{ applicationId },
		{
			enabled: !!applicationId,
			staleTime: 60_000,
			refetchInterval: false,
		},
	);
	const { data: githubHead } = api.application.githubHeadCommit.useQuery(
		{ applicationId },
		{ enabled: !!applicationId && application?.sourceType === "github" },
	);
	const { data: deployments } = api.deployment.all.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);
	const latestDoneDeployment = useMemo(() => {
		if (!deployments?.length) return null;
		return (
			deployments.find((d) => d.status === "done" && d.dewebPublish) ??
			deployments[0]
		);
	}, [deployments]);
	const headerCommit = useMemo(() => {
		if (latestDoneDeployment) {
			const fromDeployment = deploymentCommitInfo(latestDoneDeployment);
			if (fromDeployment) {
				return fromDeployment;
			}
		}
		if (githubHead?.sha) {
			const rawMessage = githubHead.message?.trim() || null;
			return {
				sha: githubHead.sha,
				shortSha:
					githubHead.shortSha?.trim() || githubHead.sha.slice(0, 7),
				message: rawMessage ? truncateCommitMessage(rawMessage) : null,
			};
		}
		return null;
	}, [latestDoneDeployment, githubHead]);

	const headerCommitHref = useMemo(() => {
		if (!headerCommit?.sha) {
			return githubHead?.htmlUrl ?? null;
		}
		if (application?.owner && application?.repository) {
			return githubCommitUrl(
				application.owner,
				application.repository,
				headerCommit.sha,
			);
		}
		return githubHead?.htmlUrl ?? null;
	}, [headerCommit, application, githubHead]);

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
								{project.description ? (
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
										<a
											href={
												githubHead?.repositoryUrl ??
												`https://github.com/${application.owner}/${application.repository}`
											}
											target="_blank"
											rel="noreferrer"
											className="w-fit font-medium text-foreground hover:underline"
										>
											{application.owner}/{application.repository}
											{application.branch ? ` · ${application.branch}` : ""}
										</a>
										{headerCommit ? (
											<DeploymentCommitLine
												shortSha={headerCommit.shortSha}
												message={headerCommit.message}
												commitHref={headerCommitHref}
											/>
										) : null}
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
											applicationId={applicationId}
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