import { VALID_BRANCH_REGEX } from "@tapehost/server/utils/git-branch-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { CheckIcon, ChevronsUpDown, Github, Loader2, Unlink } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { AddGithubProvider } from "@/components/dashboard/settings/git/github/add-github-provider";
import { DialogAction } from "@/components/shared/dialog-action";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
} from "@/components/ui/command";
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
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectSeparator,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { ProjectAutoDeploySettingsCard } from "@/components/dashboard/projects/project-auto-deploy-settings-card";
import { api } from "@/utils/api";

const schema = z.object({
	githubId: z.string().min(1, "Connect GitHub first"),
	owner: z.string().min(1, "Select a repository"),
	repo: z.string().min(1, "Select a repository"),
	branch: z
		.string()
		.min(1, "Branch is required")
		.regex(VALID_BRANCH_REGEX, "Invalid branch name"),
	buildPath: z.string().min(1, "Root directory is required").default("/"),
});

type FormValues = z.infer<typeof schema>;

interface Props {
	projectId: string;
	initialBuildPath?: string | null;
	onConnected?: () => void;
}

export const CliConnectGithubConfiguration = ({
	projectId,
	initialBuildPath,
	onConnected,
}: Props) => {
	const utils = api.useUtils();
	const [repoOpen, setRepoOpen] = useState(false);
	const [accountSelectOpen, setAccountSelectOpen] = useState(false);

	const { data: project } = api.project.one.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);
	const { data: githubProviders, isPending: providersLoading } =
		api.github.githubProviders.useQuery();
	const { data: platformGithub, isPending: platformGithubLoading } =
		api.github.platformGithub.useQuery();
	const connectPlatform = api.github.connectPlatformGithub.useMutation();
	const removeGitProvider = api.gitProvider.remove.useMutation();
	const saveGithub = api.project.saveGithub.useMutation();

	const accountDisplayName = useMemo(() => {
		const counts = new Map<string, number>();
		for (const p of githubProviders ?? []) {
			const n = p.gitProvider.name;
			counts.set(n, (counts.get(n) ?? 0) + 1);
		}
		return (p: NonNullable<typeof githubProviders>[number]) => {
			const dup = (counts.get(p.gitProvider.name) ?? 0) > 1;
			if (dup && p.githubInstallationId) {
				return `${p.gitProvider.name} (#${p.githubInstallationId})`;
			}
			return p.gitProvider.name;
		};
	}, [githubProviders]);

	const githubInstallReturnTo = useMemo(
		() => (projectId ? `/project/${projectId}?tab=configuration` : undefined),
		[projectId],
	);

	const hasLinkedGithub = (githubProviders?.length ?? 0) > 0;
	const needsGithubInstall =
		!hasLinkedGithub &&
		!platformGithub?.connected &&
		!platformGithub?.pendingGithubId;
	const needsResumeInstall =
		!hasLinkedGithub &&
		Boolean(platformGithub?.pendingGithubId) &&
		!platformGithub?.connected;

	const addGithubAccountDisabled =
		!platformGithub?.platformConnectAllowed || connectPlatform.isPending;

	const addGithubAccount = () => {
		setAccountSelectOpen(false);
		connectPlatform.mutate(
			{
				additionalInstallation: true,
				...(githubInstallReturnTo ? { returnTo: githubInstallReturnTo } : {}),
			},
			{
				onSuccess: (data) => {
					if (data.alreadyConnected) {
						void utils.github.githubProviders.invalidate();
						return;
					}
					if (data.installUrl) {
						window.location.href = data.installUrl;
					}
				},
				onError: (error) => {
					toast.error(error.message);
				},
			},
		);
	};

	const form = useForm<FormValues>({
		resolver: zodResolver(schema),
		defaultValues: {
			githubId: "",
			owner: "",
			repo: "",
			branch: "",
			buildPath: initialBuildPath?.trim() || "/",
		},
	});

	const githubId = form.watch("githubId");
	const owner = form.watch("owner");
	const repo = form.watch("repo");
	const selectedProvider = githubProviders?.find((p) => p.githubId === githubId);

	const disconnectGithubAccount = async () => {
		if (!selectedProvider) return;
		try {
			await removeGitProvider.mutateAsync({
				gitProviderId: selectedProvider.gitProvider.gitProviderId,
			});
			form.setValue("githubId", "");
			form.setValue("owner", "");
			form.setValue("repo", "");
			form.setValue("branch", "");
			await Promise.all([
				utils.github.githubProviders.invalidate(),
				utils.github.platformGithub.invalidate(),
				utils.gitProvider.getAll.invalidate(),
			]);
			toast.success("GitHub account disconnected");
		} catch (err) {
			toast.error(
				err instanceof Error
					? err.message
					: "Failed to disconnect GitHub account",
			);
		}
	};

	const { data: repositories, isPending: reposLoading } =
		api.github.getGithubRepositories.useQuery(
			{ githubId },
			{ enabled: !!githubId },
		);

	const { data: branches, isPending: branchesLoading } =
		api.github.getGithubBranches.useQuery(
			{ owner, repo, githubId },
			{ enabled: !!owner && !!repo && !!githubId },
		);

	useEffect(() => {
		if (githubProviders?.length === 1 && !githubId) {
			form.setValue("githubId", githubProviders[0]!.githubId);
		}
	}, [githubProviders, githubId, form]);

	useEffect(() => {
		if (branches?.length && !form.getValues("branch")) {
			const preferred =
				branches.find((b) => b.name === "main") ??
				branches.find((b) => b.name === "master") ??
				branches[0];
			if (preferred) {
				form.setValue("branch", preferred.name);
			}
		}
	}, [branches, form]);

	const onSubmit = async (values: FormValues) => {
		try {
			await saveGithub.mutateAsync({
				projectId,
				githubId: values.githubId,
				owner: values.owner,
				repository: values.repo,
				branch: values.branch,
				buildPath: values.buildPath,
				watchPaths: [],
				triggerType: "push",
				enableSubmodules: false,
			});
			await utils.project.one.invalidate({ projectId });
			toast.success("GitHub repository connected");
			onConnected?.();
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to connect repository",
			);
		}
	};

	const waitingForGithubLinkState =
		(needsGithubInstall || needsResumeInstall) &&
		(providersLoading || platformGithubLoading);

	if (waitingForGithubLinkState) {
		return (
			<div className="text-muted-foreground flex items-center gap-2 text-sm">
				<Loader2 className="size-4 animate-spin" />
				Loading GitHub…
			</div>
		);
	}

	if (needsGithubInstall || needsResumeInstall) {
		return (
			<Card className="max-w-xl border bg-background">
				<CardHeader>
					<CardTitle className="flex items-center gap-2 text-lg">
						<Github className="size-5" />
						Connect Git repository
					</CardTitle>
					<CardDescription>
						This project was created from the CLI. Link a GitHub repo to deploy
						from git pushes instead of directory uploads.
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-4">
					<p className="text-muted-foreground text-sm">
						Install the Tapehost GitHub App to list repositories for your
						organization.
					</p>
					<AddGithubProvider
						direct
						returnTo={githubInstallReturnTo}
					/>
				</CardContent>
			</Card>
		);
	}

	const showAutoDeploy =
		Boolean(project?.owner && project.repository) && project?.sourceType === "cli";

	return (
		<div className="grid w-full max-w-6xl grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
			{showAutoDeploy && project ? (
				<ProjectAutoDeploySettingsCard
					projectId={projectId}
					autoDeploy={project.autoDeploy ?? true}
					autoDeployTestnet={project.autoDeployTestnet}
					autoDeployMainnet={project.autoDeployMainnet}
					autoDeployTarget={project.autoDeployTarget}
				/>
			) : null}
		<Card
			className={cn(
				"w-full min-w-0 border bg-background",
				!showAutoDeploy && "lg:col-span-2",
			)}
		>
			<CardHeader>
				<CardTitle className="flex items-center gap-2 text-lg">
					<Github className="size-5" />
					Connect Git repository
				</CardTitle>
				<CardDescription>
					Attach GitHub to this project (same app as{" "}
					<code className="text-xs">tapehost deploy</code>). Future CLI deploys
					use the linked branch unless you add a local-upload flag later.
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
							name="githubId"
							render={({ field }) => (
								<FormItem>
									<div className="flex items-center justify-between gap-2">
										<FormLabel>GitHub account</FormLabel>
										{selectedProvider ? (
											<DialogAction
												title="Disconnect GitHub account"
												description={`Disconnect ${accountDisplayName(selectedProvider)} from this organization? You can reconnect it anytime.`}
												confirmLabel="Disconnect"
												disabled={removeGitProvider.isPending}
												onClick={() => void disconnectGithubAccount()}
											>
												<button
													type="button"
													disabled={removeGitProvider.isPending}
													className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
												>
													{removeGitProvider.isPending ? (
														<Loader2 className="size-3 animate-spin" />
													) : (
														<Unlink className="size-3" />
													)}
													Disconnect
												</button>
											</DialogAction>
										) : null}
									</div>
									<Select
										open={accountSelectOpen}
										onOpenChange={setAccountSelectOpen}
										value={field.value}
										onValueChange={(value) => {
											field.onChange(value);
											form.setValue("owner", "");
											form.setValue("repo", "");
											form.setValue("branch", "");
										}}
									>
										<FormControl>
											<SelectTrigger className="h-11 bg-muted/20">
												<SelectValue placeholder="Select account" />
											</SelectTrigger>
										</FormControl>
										<SelectContent>
											{githubProviders.map((p) => (
												<SelectItem key={p.githubId} value={p.githubId}>
													{accountDisplayName(p)}
												</SelectItem>
											))}
											{platformGithub?.platformAppConfigured ? (
												<>
													<SelectSeparator />
													<div className="p-1">
														<Button
															type="button"
															variant="ghost"
															size="sm"
															className="h-9 w-full justify-start px-2 font-normal"
															disabled={addGithubAccountDisabled}
															onClick={addGithubAccount}
														>
															{connectPlatform.isPending ? (
																<Loader2 className="mr-2 size-4 animate-spin opacity-60" />
															) : null}
															+ Add account
														</Button>
													</div>
												</>
											) : null}
										</SelectContent>
									</Select>
									<FormMessage />
								</FormItem>
							)}
						/>

						<FormField
							control={form.control}
							name="repo"
							render={({ field }) => (
								<FormItem className="flex flex-col">
									<FormLabel>Repository</FormLabel>
									<Popover open={repoOpen} onOpenChange={setRepoOpen}>
										<PopoverTrigger asChild>
											<FormControl>
												<Button
													type="button"
													variant="outline"
													role="combobox"
													className={cn(
														"h-11 justify-between border-dashed bg-muted/20 font-normal",
														!field.value && "text-muted-foreground",
													)}
													disabled={!githubId || reposLoading}
												>
													<span className="truncate">
														{field.value
															? `${owner}/${field.value}`
															: "Search repositories…"}
													</span>
													{reposLoading ? (
														<Loader2 className="ml-2 size-4 shrink-0 animate-spin opacity-60" />
													) : (
														<ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
													)}
												</Button>
											</FormControl>
										</PopoverTrigger>
										<PopoverContent
											className="w-[var(--radix-popover-trigger-width)] p-0"
											align="start"
										>
											<Command>
												<CommandInput placeholder="Filter repositories…" />
												<CommandEmpty>
													{reposLoading
														? "Loading…"
														: "No repositories found"}
												</CommandEmpty>
												<CommandGroup className="max-h-64 overflow-auto">
													{repositories?.map((r) => (
														<CommandItem
															key={r.full_name}
															value={r.full_name}
															onSelect={() => {
																const [o, name] = r.full_name.split("/");
																form.setValue("owner", o ?? "");
																form.setValue("repo", name ?? "");
																form.setValue("branch", "");
																field.onChange(name ?? "");
																setRepoOpen(false);
															}}
														>
															<CheckIcon
																className={cn(
																	"mr-2 size-4",
																	field.value === r.name
																		? "opacity-100"
																		: "opacity-0",
																)}
															/>
															{r.full_name}
														</CommandItem>
													))}
												</CommandGroup>
											</Command>
										</PopoverContent>
									</Popover>
									<FormMessage />
								</FormItem>
							)}
						/>

						<FormField
							control={form.control}
							name="branch"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Production branch</FormLabel>
									<Select
										value={field.value}
										onValueChange={field.onChange}
										disabled={!repo || branchesLoading}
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
											placeholder="/"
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

						<Button
							type="submit"
							className="w-fit"
							isLoading={saveGithub.isPending}
						>
							Connect repository
						</Button>
					</form>
				</Form>
			</CardContent>
		</Card>
		</div>
	);
};