import { VALID_BRANCH_REGEX } from "@tapehost/server/utils/git-branch-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { Rocket } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Form,
	FormControl,
	FormDescription,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { api } from "@/utils/api";
import { useStaticDeployWithGasPreflight } from "@/components/dashboard/application/deployments/use-static-deploy-with-gas-preflight";
import { CliConnectGithubConfiguration } from "@/components/dashboard/projects/cli-connect-github-configuration";
import { ProjectAutoDeploySettingsCard } from "@/components/dashboard/projects/project-auto-deploy-settings-card";

const schema = z.object({
	branch: z
		.string()
		.min(1, "Branch is required")
		.regex(VALID_BRANCH_REGEX, "Invalid branch name"),
	buildPath: z.string().min(1, "Root directory is required").default("/"),
});

type FormValues = z.infer<typeof schema>;

interface Props {
	projectId: string;
	onDeployed?: () => void;
}

export const ServerlessProjectConfiguration = ({
	projectId,
	onDeployed,
}: Props) => {
	const utils = api.useUtils();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canDeploy = permissions?.deployment.create ?? false;

	const { data: project, refetch } = api.project.one.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);

	const { data: isServerless } = api.settings.isServerless.useQuery();
	const saveGithub = api.project.saveGithub.useMutation();
	const deployProject = api.project.deploy.useMutation();
	const staticGasPreflightEnabled =
		isServerless === true && project?.buildType === "static";
	const {
		runPreflightAndMaybeDeploy,
		modal: deployGasModal,
		isPreflighting,
		isDeploying,
	} = useStaticDeployWithGasPreflight({
		projectId,
		enabled: staticGasPreflightEnabled,
		runDeploy: (input) =>
			deployProject.mutateAsync({
				projectId: input.projectId!,
				title: input.title,
				description: input.description,
				gasPreflightAck: input.gasPreflightAck,
				networkProfile: input.networkProfile,
			}),
		onSuccess: async () => {
			toast.success("Deployment started");
			await refetch();
			await utils.deployment.allByProject.invalidate({ projectId });
			onDeployed?.();
		},
	});

	const form = useForm<FormValues>({
		defaultValues: {
			branch: "",
			buildPath: "/",
		},
		resolver: zodResolver(schema),
	});

	const githubId = project?.githubId ?? "";
	const owner = project?.owner ?? "";
	const repository = project?.repository ?? "";

	const { data: branches, isPending: branchesLoading } =
		api.github.getGithubBranches.useQuery(
			{ owner, repo: repository, githubId },
			{ enabled: !!owner && !!repository && !!githubId },
		);

	useEffect(() => {
		if (!project) return;
		form.reset({
			branch: project.branch || "",
			buildPath: project.buildPath || "/",
		});
	}, [project?.projectId, project?.branch, project?.buildPath, form]);

	const submitting =
		saveGithub.isPending ||
		deployProject.isPending ||
		isPreflighting ||
		isDeploying;

	const onSubmit = async (values: FormValues) => {
		if (!project) return;
		if (project.sourceType !== "github") {
			toast.error("Only GitHub-backed projects can be configured here");
			return;
		}
		if (!project.githubId || !project.owner || !project.repository) {
			toast.error("GitHub repository is not fully linked");
			return;
		}
		if (!canDeploy) {
			toast.error("You do not have permission to deploy");
			return;
		}

		try {
			await saveGithub.mutateAsync({
				projectId,
				githubId: project.githubId,
				owner: project.owner,
				repository: project.repository,
				branch: values.branch,
				buildPath: values.buildPath,
				watchPaths: [],
				triggerType: "push",
				enableSubmodules: project.enableSubmodules ?? false,
			});
			await runPreflightAndMaybeDeploy();
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to start deployment",
			);
		}
	};

	if (!project) {
		return (
			<p className="text-muted-foreground text-sm">Loading project…</p>
		);
	}

	if (project.sourceType === "cli") {
		return (
			<CliConnectGithubConfiguration
				projectId={projectId}
				initialBuildPath={project.buildPath}
				onConnected={() => void refetch()}
			/>
		);
	}

	if (project.sourceType === "studio") {
		return (
			<Card className="max-w-xl border bg-background">
				<CardHeader>
					<CardTitle className="text-lg">Built in Studio</CardTitle>
					<CardDescription>
						Edit this site and publish new versions directly from Studio.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<Button asChild size="sm">
						<a href={`/studio?project=${projectId}`}>Open in Studio</a>
					</Button>
				</CardContent>
			</Card>
		);
	}

	if (project.sourceType !== "github") {
		return (
			<p className="text-sm text-muted-foreground">
				Build configuration is available for GitHub-linked projects.
			</p>
		);
	}

	return (
		<>
			{deployGasModal}
			<div className="grid w-full max-w-6xl grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
				<ProjectAutoDeploySettingsCard
					projectId={projectId}
					autoDeploy={project.autoDeploy ?? true}
					autoDeployTestnet={project.autoDeployTestnet}
					autoDeployMainnet={project.autoDeployMainnet}
					autoDeployTarget={project.autoDeployTarget}
				/>
		<Card className="w-full min-w-0 border bg-background">
			<CardHeader>
				<CardTitle className="text-lg">Build configuration</CardTitle>
				<CardDescription>
					{owner && repository ? (
						<span className="font-mono text-xs">
							{owner}/{repository}
						</span>
					) : (
						"Choose branch and root directory, then deploy."
					)}
				</CardDescription>
			</CardHeader>
			<CardContent>
				<Form {...form}>
					<form
						onSubmit={form.handleSubmit(onSubmit)}
						className="flex flex-col gap-5"
					>
						<FormField
							control={form.control}
							name="branch"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Production branch</FormLabel>
									<Select
										value={field.value}
										onValueChange={field.onChange}
										disabled={branchesLoading || !repository}
									>
										<FormControl>
											<SelectTrigger className="h-11 bg-muted/20">
												<SelectValue
													placeholder={
														branchesLoading
															? "Loading branches…"
															: "Select branch"
													}
												/>
											</SelectTrigger>
										</FormControl>
										<SelectContent>
											{branches?.map((b) => (
												<SelectItem key={b.name} value={b.name}>
													{b.name}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="buildPath"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Root directory</FormLabel>
									<FormControl>
										<Input
											className="h-11 bg-muted/20 font-mono text-sm"
											placeholder="./"
											{...field}
										/>
									</FormControl>
									<FormDescription>
										Relative path to your app within the repo.
									</FormDescription>
									<FormMessage />
								</FormItem>
							)}
						/>
						{canDeploy ? (
							<Button
								type="submit"
								className="w-fit gap-2"
								isLoading={submitting}
							>
								<Rocket className="size-4" />
								Deploy
							</Button>
						) : (
							<p className="text-xs text-muted-foreground">
								You need deploy permission to run a new build.
							</p>
						)}
					</form>
				</Form>
			</CardContent>
		</Card>
			</div>
		</>
	);
};