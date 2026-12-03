import copy from "copy-to-clipboard";
import {
	Clock,
	Copy,
	Loader2,
	RefreshCcw,
	RocketIcon,
	Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { DeploymentsListSkeleton } from "@/components/shared/dashboard-skeletons";
import { AlertBlock } from "@/components/shared/alert-block";
import { DateTooltip } from "@/components/shared/date-tooltip";
import { DialogAction } from "@/components/shared/dialog-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { api, type RouterOutputs } from "@/utils/api";
import { CancelQueues } from "./cancel-queues";
import { ClearDeployments } from "./clear-deployments";
import { KillBuild } from "./kill-build";
import { RefreshToken } from "./refresh-token";
import { DewebPublishLinks } from "@/components/dashboard/deweb/deweb-publish-links";
import { ShowDeployment } from "./show-deployment";
import { useStaticDeployWithGasPreflight } from "./use-static-deploy-with-gas-preflight";
import {
	deploymentNetworkBadge,
	resolveDeploymentNetworkProfile,
} from "@/lib/deployment-network-display";
import { deploymentCommitInfo, githubCommitUrl } from "@/lib/deployment-commit";
import { DeploymentCommitLine } from "./deployment-commit-line";

interface Props {
	id: string;
	type:
		| "application"
		| "compose"
		| "schedule"
		| "server"
		| "backup"
		| "previewDeployment"
		| "volumeBackup"
		| "project";
	refreshToken?: string;
	serverId?: string;
	gitHubRepository?: { owner: string; repository: string } | null;
	/** Default source label when a deployment row has no explicit `source`. */
	projectSource?: string | null;
	/** Serverless org project with static build (gas preflight + redeploy). */
	staticBuild?: boolean;
}

const deploymentSourceLabel = (source: string | null | undefined) => {
	switch (source) {
		case "studio":
			return "Studio";
		case "cli":
			return "CLI";
		case "github":
			return "GitHub";
		case "gitlab":
			return "GitLab";
		case "bitbucket":
			return "Bitbucket";
		case "gitea":
			return "Gitea";
		case "git":
			return "Git";
		case "docker":
			return "Docker";
		case "drop":
			return "Drop";
		default:
			return null;
	}
};

export const formatDuration = (seconds: number) => {
	if (seconds < 60) return `${seconds}s`;
	const minutes = Math.floor(seconds / 60);
	const remainingSeconds = seconds % 60;
	return `${minutes}m ${remainingSeconds}s`;
};

const deploymentStatusLabel = (
	status: RouterOutputs["deployment"]["all"][number]["status"],
) => {
	switch (status) {
		case "done":
			return "Ready";
		case "running":
			return "Building";
		case "queued":
			return "Queued";
		case "error":
			return "Failed";
		case "cancelled":
			return "Cancelled";
		default:
			return "Idle";
	}
};

const deploymentStatusDotClass = (
	status: RouterOutputs["deployment"]["all"][number]["status"],
) => {
	switch (status) {
		case "done":
			return "bg-emerald-500";
		case "running":
			return "bg-amber-500 animate-pulse";
		case "queued":
			return "bg-sky-500";
		case "error":
			return "bg-red-500";
		case "cancelled":
			return "bg-muted-foreground/40";
		default:
			return "bg-muted-foreground/40";
	}
};

export const ShowDeployments = ({
	id,
	type,
	refreshToken,
	serverId,
	gitHubRepository,
	projectSource,
	staticBuild,
}: Props) => {
	const [activeLog, setActiveLog] = useState<
		RouterOutputs["deployment"]["all"][number] | null
	>(null);
	const [removingDeploymentIds, setRemovingDeploymentIds] = useState<
		Set<string>
	>(new Set());
	const {
		data: deployments,
		isPending,
		isError,
		error,
	} = api.deployment.allByType.useQuery(
		{
			id,
			type,
		},
		{
			enabled: !!id,
			refetchInterval: (query) => (query.state.error ? false : 1000),
		},
	);
	const isLoadingDeployments = isPending && !deployments;

	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: isServerless } = api.settings.isServerless.useQuery();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canRedeploy = permissions?.deployment.create ?? false;
	const canCancelDeployment = permissions?.deployment.cancel ?? false;

	const { mutateAsync: rollback, isPending: isRollingBack } =
		api.rollback.rollback.useMutation();
	const { mutateAsync: retryDeploy, isPending: isRetrying } =
		api.application.redeploy.useMutation();
	const { mutateAsync: retryProjectDeploy, isPending: isRetryingProject } =
		api.project.redeploy.useMutation();
	const { data: applicationMeta } = api.application.one.useQuery(
		{ applicationId: id },
		{ enabled: type === "application" && !!id },
	);
	const staticGasPreflightEnabled =
		isServerless === true &&
		((type === "application" && applicationMeta?.buildType === "static") ||
			(type === "project" && staticBuild === true));
	const {
		runPreflightAndMaybeDeploy: runRedeployWithGas,
		modal: redeployGasModal,
		isPreflighting: isRedeployPreflighting,
	} = useStaticDeployWithGasPreflight({
		applicationId: type === "application" ? id : undefined,
		projectId: type === "project" ? id : undefined,
		enabled: staticGasPreflightEnabled,
		runDeploy: (input) =>
			type === "project"
				? retryProjectDeploy({
						projectId: input.projectId!,
						title: input.title,
						description: input.description,
						gasPreflightAck: input.gasPreflightAck,
						networkProfile: input.networkProfile,
					})
				: retryDeploy({
						applicationId: input.applicationId!,
						title: input.title,
						description: input.description,
						gasPreflightAck: input.gasPreflightAck,
						networkProfile: input.networkProfile,
					}),
		onSuccess: async () => {
			toast.success("Deployment started");
		},
	});
	const { mutateAsync: killProcess, isPending: isKillingProcess } =
		api.deployment.killProcess.useMutation();
	const { mutateAsync: removeDeployment } =
		api.deployment.removeDeployment.useMutation();

	// Cancel deployment mutations
	const {
		mutateAsync: cancelApplicationDeployment,
		isPending: isCancellingApp,
	} = api.application.cancelDeployment.useMutation();
	const {
		mutateAsync: cancelComposeDeployment,
		isPending: isCancellingCompose,
	} = api.compose.cancelDeployment.useMutation();

	const [url, setUrl] = React.useState("");

	const webhookUrl = useMemo(
		() =>
			`${url}/api/deploy${type === "compose" ? "/compose" : ""}/${refreshToken}`,
		[url, refreshToken, type],
	);

	// Check for stuck deployment (more than 9 minutes) - only for the most recent deployment
	const stuckDeployment = useMemo(() => {
		if (!isCloud || !deployments || deployments.length === 0) return null;

		const now = Date.now();
		const NINE_MINUTES = 10 * 60 * 1000; // 9 minutes in milliseconds

		// Get the most recent deployment (first in the list since they're sorted by date)
		const mostRecentDeployment = deployments[0];

		if (
			!mostRecentDeployment ||
			mostRecentDeployment.status !== "running" ||
			!mostRecentDeployment.startedAt
		) {
			return null;
		}

		const startTime = new Date(mostRecentDeployment.startedAt).getTime();
		const elapsed = now - startTime;

		return elapsed > NINE_MINUTES ? mostRecentDeployment : null;
	}, [isCloud, deployments]);
	useEffect(() => {
		setUrl(document.location.origin);
	}, []);

	return (
		<Card className="bg-background border-0">
			{redeployGasModal}
			<CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
				<CardTitle className="text-xl">Deployments</CardTitle>
				<div className="flex flex-row items-center flex-wrap gap-2">
					{(type === "application" || type === "compose") && (
						<ClearDeployments id={id} type={type} />
					)}
					{(type === "application" || type === "compose") && (
						<KillBuild id={id} type={type} />
					)}
					{(type === "application" || type === "compose") && (
						<CancelQueues id={id} type={type} />
					)}
				</div>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				{stuckDeployment && (type === "application" || type === "compose") && (
					<AlertBlock
						type="warning"
						className="flex-col items-start w-full p-4"
					>
						<div className="flex flex-col gap-3">
							<div>
								<div className="font-medium text-sm mb-1">
									Build appears to be stuck
								</div>
								<p className="text-sm">
									Hey! Looks like the build has been running for more than 10
									minutes. Would you like to cancel this deployment?
								</p>
							</div>
							<Button
								variant="destructive"
								size="sm"
								className="w-fit"
								isLoading={
									type === "application" ? isCancellingApp : isCancellingCompose
								}
								onClick={async () => {
									try {
										if (type === "application") {
											await cancelApplicationDeployment({
												applicationId: id,
											});
										} else if (type === "compose") {
											await cancelComposeDeployment({
												composeId: id,
											});
										}
										toast.success("Deployment cancellation requested");
									} catch (error) {
										toast.error(
											error instanceof Error
												? error.message
												: "Failed to cancel deployment",
										);
									}
								}}
							>
								Cancel Deployment
							</Button>
						</div>
					</AlertBlock>
				)}
				{refreshToken && type !== "project" && (
					<div className="flex flex-col gap-2 text-sm">
						<span>
							If you want to re-deploy this application use this URL in the
							config of your git provider or docker
						</span>
						<div className="flex flex-row items-center gap-2 flex-wrap">
							<span>Webhook URL: </span>
							<div className="flex flex-row items-center gap-2">
								<Badge
									tabIndex={0}
									aria-label="Copy webhook URL to clipboard"
									className="p-2 rounded-md ml-1 mr-1 hover:border-primary hover:text-primary-foreground hover:bg-primary hover:cursor-pointer whitespace-normal break-all"
									variant="outline"
									onKeyDown={(event) => {
										if (event.key === "Enter" || event.key === " ") {
											event.preventDefault();
											copy(webhookUrl);
											toast.success("Copied to clipboard.");
										}
									}}
									onClick={() => {
										copy(webhookUrl);
										toast.success("Copied to clipboard.");
									}}
								>
									{webhookUrl}
									<Copy className="h-4 w-4 ml-2" />
								</Badge>
								{(type === "application" || type === "compose") && (
									<RefreshToken id={id} type={type} />
								)}
							</div>
						</div>
					</div>
				)}

				{isError ? (
					<AlertBlock type="error" className="mt-4">
						{error?.message ?? "Failed to load deployments."}
					</AlertBlock>
				) : isLoadingDeployments ? (
					<DeploymentsListSkeleton />
				) : deployments?.length === 0 ? (
					<div className="flex w-full flex-col items-center justify-center gap-3 pt-10 min-h-[25vh]">
						<RocketIcon className="size-8 text-muted-foreground" />
						<span className="text-base text-muted-foreground">
							No deployments found
						</span>
					</div>
				) : (
					<div className="flex flex-col gap-2">
						{deployments?.map((deployment) => {
							const titleText = deployment?.title?.trim() || "";
							const commit = deploymentCommitInfo(deployment);
							const commitHref =
								commit?.sha && gitHubRepository
									? githubCommitUrl(
											gitHubRepository.owner,
											gitHubRepository.repository,
											commit.sha,
										)
									: null;
							const canDelete =
								canCancelDeployment &&
								(deployment.status === "done" ||
									deployment.status === "error");
							const networkProfile = resolveDeploymentNetworkProfile(
								deployment,
							);
							const sourceLabel = deploymentSourceLabel(
								("source" in deployment && typeof deployment.source === "string"
									? deployment.source
									: null) ?? projectSource,
							);
							const showDeweb =
								deployment.status === "done" && deployment.dewebPublish;
							const buildDurationSeconds =
								deployment.startedAt && deployment.finishedAt
									? Math.floor(
											(new Date(deployment.finishedAt).getTime() -
												new Date(deployment.startedAt).getTime()) /
												1000,
										)
									: null;

							return (
								<div
									key={deployment.deploymentId}
									className="overflow-hidden rounded-xl border bg-background/80 transition-colors hover:bg-muted/25"
								>
									<div className="flex flex-col gap-3 p-4 sm:p-5">
										<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
											<div className="flex min-w-0 flex-1 flex-col gap-1.5">
												<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
													<span
														className={cn(
															"inline-flex items-center gap-1.5 font-medium text-foreground",
														)}
													>
														<span
															className={cn(
																"size-2 rounded-full",
																deploymentStatusDotClass(deployment.status),
															)}
														/>
														{deploymentStatusLabel(deployment.status)}
													</span>
													<span aria-hidden>·</span>
													<DateTooltip date={deployment.createdAt} />
													{sourceLabel ? (
														<>
															<span aria-hidden>·</span>
															<Badge variant="outline" className="text-xs">
																{sourceLabel}
															</Badge>
														</>
													) : null}
													{networkProfile ? (
														<>
															<span aria-hidden>·</span>
															<Badge variant="secondary" className="text-xs">
																{deploymentNetworkBadge(networkProfile)}
															</Badge>
														</>
													) : null}
													{buildDurationSeconds != null ? (
														<>
															<span aria-hidden>·</span>
															<span className="inline-flex items-center gap-1 tabular-nums">
																<Clock className="size-3" />
																{formatDuration(buildDurationSeconds)}
															</span>
														</>
													) : null}
												</div>

												{commit ? (
													<DeploymentCommitLine
														shortSha={commit.shortSha || null}
														message={commit.message}
														commitHref={commitHref}
													/>
												) : titleText ? (
													<p className="truncate text-xs text-foreground">
														{titleText}
													</p>
												) : null}
											</div>

											<div className="flex w-full shrink-0 flex-wrap items-center gap-1.5 sm:w-auto sm:justify-end">
											{canCancelDeployment &&
												((deployment.pid && deployment.status === "running") ||
													(isServerless &&
														(deployment.status === "running" ||
															deployment.status === "queued"))) && (
												<DialogAction
													title="Kill Process"
													description="Are you sure you want to stop this deployment?"
													type="default"
													onClick={async () => {
														await killProcess({
															deploymentId: deployment.deploymentId,
														})
															.then(() => {
																toast.success("Process killed successfully");
															})
															.catch(() => {
																toast.error("Error killing process");
															});
													}}
												>
													<Button
														variant="destructive"
														size="sm"
														isLoading={isKillingProcess}
														className="w-full sm:w-auto"
													>
														Kill Process
													</Button>
												</DialogAction>
											)}
											<Button
												variant="outline"
												size="sm"
												onClick={() => {
													setActiveLog(deployment);
												}}
												className="w-full sm:w-auto"
											>
												Logs
											</Button>

											{deployment.status === "error" &&
												(type === "application" || type === "project") &&
												canRedeploy && (
													<DialogAction
														title="Redeploy"
														description="Start a new build with the current branch, root directory, and build settings?"
														type="default"
														onClick={async () => {
															try {
																await runRedeployWithGas();
															} catch (error) {
																toast.error(
																	error instanceof Error
																		? error.message
																		: "Failed to start redeploy",
																);
															}
														}}
													>
														<Button
															variant="default"
															size="sm"
															isLoading={
																isRetrying ||
																isRetryingProject ||
																isRedeployPreflighting
															}
															className="w-full gap-1.5 sm:w-auto"
														>
															<RefreshCcw className="size-4" />
															Redeploy
														</Button>
													</DialogAction>
												)}

											{canDelete && (
												<DialogAction
													title="Delete Deployment"
													description="Are you sure you want to delete this deployment? This action cannot be undone."
													type="default"
													onClick={async () => {
														setRemovingDeploymentIds((deploymentIds) => {
															const nextDeploymentIds = new Set(deploymentIds);
															nextDeploymentIds.add(deployment.deploymentId);
															return nextDeploymentIds;
														});
														try {
															await removeDeployment({
																deploymentId: deployment.deploymentId,
															});
															toast.success("Deployment deleted successfully");
														} catch (error) {
															toast.error("Error deleting deployment");
														} finally {
															setRemovingDeploymentIds((deploymentIds) => {
																const nextDeploymentIds = new Set(
																	deploymentIds,
																);
																nextDeploymentIds.delete(
																	deployment.deploymentId,
																);
																return nextDeploymentIds;
															});
														}
													}}
												>
													<Button
														variant="destructive"
														size="sm"
														isLoading={removingDeploymentIds.has(
															deployment.deploymentId,
														)}
													>
														Delete
														<Trash2 className="size-4" />
													</Button>
												</DialogAction>
											)}

											{deployment?.rollback &&
												deployment.status === "done" &&
												type === "application" && (
													<DialogAction
														title="Rollback to this deployment"
														description={
															<div className="flex flex-col gap-3">
																<p>
																	Are you sure you want to rollback to this
																	deployment?
																</p>
																<AlertBlock type="info" className="text-sm">
																	Please wait a few seconds while the image is
																	pulled from the registry. Your application
																	should be running shortly.
																</AlertBlock>
															</div>
														}
														type="default"
														onClick={async () => {
															await rollback({
																rollbackId: deployment.rollback.rollbackId,
															})
																.then(() => {
																	toast.success(
																		"Rollback initiated successfully",
																	);
																})
																.catch(() => {
																	toast.error("Error initiating rollback");
																});
														}}
													>
														<Button
															variant="secondary"
															size="sm"
															isLoading={isRollingBack}
															className="w-full sm:w-auto"
														>
															<RefreshCcw className="size-4 text-primary group-hover:text-red-500" />
															Rollback
														</Button>
													</DialogAction>
												)}
											</div>
										</div>

										{showDeweb ? (
											<div className="rounded-lg bg-muted/30 px-3 py-2.5">
												<DewebPublishLinks
													snapshot={deployment.dewebPublish!}
													compact
													retryBindingLoading={
														isRedeployPreflighting || isRetrying
													}
													onRetryBinding={
														canRedeploy && type === "application"
															? () =>
																	void runRedeployWithGas({
																		title: "Retry Tape URL binding",
																		description:
																			"Bind-only retry — no site re-upload.",
																	})
															: undefined
													}
												/>
											</div>
										) : null}
									</div>
								</div>
							);
						})}
					</div>
				)}
				<ShowDeployment
					serverId={activeLog?.buildServerId || serverId}
					open={Boolean(activeLog)}
					onClose={() => setActiveLog(null)}
					logPath={activeLog?.logPath ?? null}
					errorMessage={activeLog?.errorMessage || ""}
					deploymentId={activeLog?.deploymentId}
				/>
			</CardContent>
		</Card>
	);
};
