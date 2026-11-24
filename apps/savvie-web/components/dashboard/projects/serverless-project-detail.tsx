import { Loader2, PlusIcon } from "lucide-react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";
import { ShowDeployments } from "@/components/dashboard/application/deployments/show-deployments";
import { ShowDomains } from "@/components/dashboard/application/domains/show-domains";
import { ShowEnvironment } from "@/components/dashboard/application/environment/show";
import { UpdateApplication } from "@/components/dashboard/application/update-application";
import { DeleteService } from "@/components/dashboard/compose/delete-service";
import { BreadcrumbSidebar } from "@/components/shared/breadcrumb-sidebar";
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
import { api } from "@/utils/api";
import { useWhitelabeling } from "@/utils/hooks/use-whitelabeling";

type ProjectTab = "deployments" | "domains" | "variables";

const TAB_VALUES: ProjectTab[] = ["deployments", "domains", "variables"];

const parseTab = (value: string | string[] | undefined): ProjectTab => {
	const raw = typeof value === "string" ? value : "deployments";
	if (raw === "settings") {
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

	const { data: isServerless } = api.settings.isServerless.useQuery();
	const { data: project, isPending: projectLoading } = api.project.one.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);
	const { data: permissions } = api.user.getPermissions.useQuery();
	const tab =
		tabFromUrl === "deployments" && !permissions?.deployment.read
			? permissions?.domain.read
				? "domains"
				: "variables"
			: tabFromUrl;
	const updateApplication = api.application.update.useMutation();
	const { config: whitelabeling } = useWhitelabeling();
	const appName = whitelabeling?.appName || "Savvie";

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

	useEffect(() => {
		if (
			isServerless === false &&
			projectId &&
			defaultEnvironment?.environmentId
		) {
			router.replace(
				`/dashboard/project/${projectId}/environment/${defaultEnvironment.environmentId}`,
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
				pathname: `/dashboard/project/${projectId}`,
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
		<div className="flex w-full flex-col gap-4 p-4">
			<Head>
				<title>
					{project.name} | {appName}
				</title>
			</Head>
			<BreadcrumbSidebar
				list={[
					{ name: "Projects", href: "/dashboard/projects" },
					{ name: project.name },
				]}
			/>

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
							<Link href="/dashboard/projects/new">
								<PlusIcon className="mr-2 size-4" />
								Import from GitHub
							</Link>
						</Button>
					</CardContent>
				</Card>
			) : (
				<Card className="h-full w-full rounded-xl bg-sidebar p-2.5">
					<div className="rounded-xl bg-background shadow-md">
						<CardHeader className="flex w-full min-w-0 flex-row items-center justify-between">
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
								{application?.owner && application.repository ? (
									<p className="text-sm text-muted-foreground">
										{application.owner}/{application.repository}
										{application.branch ? ` · ${application.branch}` : ""}
									</p>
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
						<CardContent className="space-y-2 border-t py-8">
							<Tabs
								value={tab}
								className="w-full"
								onValueChange={(value) => setTab(value as ProjectTab)}
							>
								<TabsList className="flex justify-start gap-6 overflow-auto max-md:gap-3">
									{permissions?.deployment.read && (
										<TabsTrigger value="deployments">Deployments</TabsTrigger>
									)}
									{permissions?.domain.read && (
										<TabsTrigger value="domains">Domains</TabsTrigger>
									)}
									{permissions?.envVars.read && (
										<TabsTrigger value="variables">Variables</TabsTrigger>
									)}
								</TabsList>

								{permissions?.deployment.read && (
									<TabsContent value="deployments" className="pt-4">
										<ShowDeployments id={applicationId} type="application" />
									</TabsContent>
								)}
								{permissions?.domain.read && (
									<TabsContent value="domains" className="pt-4">
										<ShowDomains id={applicationId} type="application" />
									</TabsContent>
								)}
								{permissions?.envVars.read && (
									<TabsContent value="variables" className="pt-4">
										<ShowEnvironment applicationId={applicationId} />
									</TabsContent>
								)}
							</Tabs>
						</CardContent>
					</div>
				</Card>
			)}
		</div>
	);
};