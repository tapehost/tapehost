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

const schema = z.object({
	branch: z
		.string()
		.min(1, "Branch is required")
		.regex(VALID_BRANCH_REGEX, "Invalid branch name"),
	buildPath: z.string().min(1, "Root directory is required").default("/"),
});

type FormValues = z.infer<typeof schema>;

interface Props {
	applicationId: string;
	onDeployed?: () => void;
}

export const ServerlessProjectConfiguration = ({
	applicationId,
	onDeployed,
}: Props) => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canDeploy = permissions?.deployment.create ?? false;

	const { data: application, refetch } = api.application.one.useQuery(
		{ applicationId },
		{ enabled: !!applicationId },
	);

	const { data: isServerless } = api.settings.isServerless.useQuery();
	const saveGithub = api.application.saveGithubProvider.useMutation();
	const deployApplication = api.application.deploy.useMutation();
	const staticGasPreflightEnabled =
		isServerless === true && application?.buildType === "static";
	const {
		runPreflightAndMaybeDeploy,
		modal: deployGasModal,
		isPreflighting,
	} = useStaticDeployWithGasPreflight({
		applicationId,
		enabled: staticGasPreflightEnabled,
		runDeploy: (input) => deployApplication.mutateAsync(input),
		onSuccess: async () => {
			toast.success("Deployment started");
			await refetch();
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

	const githubId = application?.githubId ?? "";
	const owner = application?.owner ?? "";
	const repository = application?.repository ?? "";

	const { data: branches, isPending: branchesLoading } =
		api.github.getGithubBranches.useQuery(
			{ owner, repo: repository, githubId },
			{ enabled: !!owner && !!repository && !!githubId },
		);

	useEffect(() => {
		if (!application) return;
		form.reset({
			branch: application.branch || "",
			buildPath: application.buildPath || "/",
		});
	}, [application?.applicationId, application?.branch, application?.buildPath, form]);

	const submitting =
		saveGithub.isPending ||
		deployApplication.isPending ||
		isPreflighting;

	const onSubmit = async (values: FormValues) => {
		if (!application) return;
		if (application.sourceType !== "github") {
			toast.error("Only GitHub-backed projects can be configured here");
			return;
		}
		if (!application.githubId || !application.owner || !application.repository) {
			toast.error("GitHub repository is not fully linked");
			return;
		}
		if (!canDeploy) {
			toast.error("You do not have permission to deploy");
			return;
		}

		try {
			await saveGithub.mutateAsync({
				applicationId,
				githubId: application.githubId,
				owner: application.owner,
				repository: application.repository,
				branch: values.branch,
				buildPath: values.buildPath,
				watchPaths: application.watchPaths ?? [],
				triggerType: application.triggerType ?? "push",
				enableSubmodules: application.enableSubmodules ?? false,
			});
			await runPreflightAndMaybeDeploy();
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to start deployment",
			);
		}
	};

	if (!application) {
		return (
			<p className="text-muted-foreground text-sm">Loading project…</p>
		);
	}

	if (application.sourceType === "cli") {
		return (
			<CliConnectGithubConfiguration
				applicationId={applicationId}
				initialBuildPath={application.buildPath}
				onConnected={() => void refetch()}
			/>
		);
	}

	if (application.sourceType !== "github") {
		return (
			<p className="text-sm text-muted-foreground">
				Build configuration is available for GitHub-linked projects.
			</p>
		);
	}

	return (
		<>
			{deployGasModal}
		<Card className="max-w-xl border bg-background">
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
		</>
	);
};