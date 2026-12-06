import { VALID_BRANCH_REGEX } from "@tapehost/server/utils/git-branch-validation";
import { standardSchemaResolver as zodResolver } from "@hookform/resolvers/standard-schema";
import { ArrowLeft, CheckIcon, ChevronsUpDown, Loader2, Unlink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { AddGithubProvider } from "@/components/dashboard/settings/git/github/add-github-provider";
import { DialogAction } from "@/components/shared/dialog-action";
import { GithubIcon } from "@/components/icons/data-tools-icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { slugify } from "@/lib/slug";
import { DashboardPageFrame } from "@/components/layouts/dashboard-page-frame";
import { stripGithubInstallQuery } from "@/lib/github-connect-return";
import { api } from "@/utils/api";
import { ServerlessProjectFirstDeployPreflight } from "@/components/dashboard/projects/serverless-project-first-deploy-preflight";

const schema = z.object({
	githubId: z.string().min(1, "Connect GitHub first"),
	owner: z.string().min(1, "Select a repository"),
	repo: z.string().min(1, "Select a repository"),
	branch: z
		.string()
		.min(1, "Branch is required")
		.regex(VALID_BRANCH_REGEX, "Invalid branch name"),
	projectName: z
		.string()
		.min(1, "Project name is required")
		.refine(
			(name) => {
				const trimmedName = name.trim();
				const validNameRegex =
					/^[\p{L}\p{N}_-][\p{L}\p{N}\s_.-]*[\p{L}\p{N}_-]$/u;
				return validNameRegex.test(trimmedName);
			},
			{
				message:
					"Project name must start and end with a letter, number, hyphen or underscore. Spaces are allowed in between.",
			},
		)
		.refine((name) => !/^\d/.test(name.trim()), {
			message: "Project name cannot start with a number",
		})
		.transform((name) => name.trim()),
	buildPath: z.string().min(1, "Root directory is required").default("/"),
});

type FormValues = z.infer<typeof schema>;

const steps = [
	{ id: "github", label: "GitHub" },
	{ id: "import", label: "Repository" },
	{ id: "configure", label: "Configure" },
] as const;

const NEW_PROJECT_GITHUB_RETURN = "/projects/new";

export const CreateServerlessProject = () => {
	const router = useRouter();
	const utils = api.useUtils();
	const [repoOpen, setRepoOpen] = useState(false);
	const [accountSelectOpen, setAccountSelectOpen] = useState(false);
	const { data: githubProviders, isPending: providersLoading } =
		api.github.githubProviders.useQuery();
	const { data: platformGithub } = api.github.platformGithub.useQuery();
	const connectPlatform = api.github.connectPlatformGithub.useMutation();
	const removeGitProvider = api.gitProvider.remove.useMutation();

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

	const addGithubAccountDisabled =
		!platformGithub?.platformConnectAllowed || connectPlatform.isPending;

	const addGithubAccount = () => {
		setAccountSelectOpen(false);
		connectPlatform.mutate(
			{
				additionalInstallation: true,
				returnTo: NEW_PROJECT_GITHUB_RETURN,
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
			projectName: "",
			buildPath: "/",
		},
	});

	const githubId = form.watch("githubId");
	const owner = form.watch("owner");
	const repo = form.watch("repo");
	const branch = form.watch("branch");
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
		if (repo && !form.getValues("projectName")) {
			form.setValue("projectName", repo);
		}
	}, [repo, form]);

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

	useEffect(() => {
		const gh = router.query.github;
		if (gh === "installed") {
			toast.success("GitHub connected");
			stripGithubInstallQuery(router);
		} else if (gh === "duplicate_installation") {
			toast.error(
				"That GitHub installation is already linked. Sign in as a different GitHub user, or choose another organization on the install screen.",
			);
			stripGithubInstallQuery(router);
		}
	}, [router.pathname, router.query.github, router]);

	const createProject = api.project.create.useMutation();
	const saveGithub = api.project.saveGithub.useMutation();
	const hasGithub = (githubProviders?.length ?? 0) > 0;
	const [preflightDeployProjectId, setPreflightDeployProjectId] = useState<
		string | null
	>(null);

	const activeStep = !hasGithub
		? 0
		: !repo
			? 1
			: !branch
				? 1
				: 2;

	const [submitting, setSubmitting] = useState(false);

	const onSubmit = async (values: FormValues) => {
		setSubmitting(true);
		try {
			const projectResult = await createProject.mutateAsync({
				name: values.projectName,
				description: "",
				tapeoutServiceKind: "deweb_frontend",
			});

			const projectId = projectResult.project.projectId;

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

			await utils.project.all.invalidate();
			await utils.project.one.invalidate({ projectId });

			toast.success("Project created");
			setPreflightDeployProjectId(projectId);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Failed to create project",
			);
		} finally {
			setSubmitting(false);
		}
	};

	const pageBody = providersLoading ? (
		<div className="flex min-h-[50vh] items-center justify-center">
			<Loader2 className="size-6 animate-spin text-muted-foreground" />
		</div>
	) : !hasGithub ? (
		<div className="flex flex-col items-center justify-center gap-6 px-6 py-16 text-center">
			<div className="flex size-14 items-center justify-center rounded-2xl border bg-muted/30">
				<GithubIcon className="size-7" />
			</div>
			<div className="flex max-w-md flex-col gap-2">
				<h2 className="text-lg font-semibold tracking-tight">
					Connect your GitHub account
				</h2>
				<p className="text-sm text-muted-foreground">
					Install the Tapehost GitHub App to list and import your repositories.
				</p>
			</div>
			<AddGithubProvider direct returnTo={NEW_PROJECT_GITHUB_RETURN} />
			<Button variant="ghost" asChild className="mt-2">
				<Link href="/projects">Back to projects</Link>
			</Button>
		</div>
	) : (
		<Form {...form}>
			<form onSubmit={form.handleSubmit(onSubmit)}>
				<div className="divide-y">
					<section className="space-y-5 px-6 py-8">
						<div>
							<p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
								Repository
							</p>
							<p className="mt-1 text-sm text-muted-foreground">
								Select where your code lives on GitHub.
							</p>
						</div>
						<div className="grid gap-5 lg:grid-cols-4">
							<FormField
								control={form.control}
								name="githubId"
								render={({ field }) => (
									<FormItem className="lg:col-span-1">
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
												{githubProviders?.map((p) => (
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
									<FormItem className="flex flex-col lg:col-span-3">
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
																	form.setValue("projectName", name ?? "");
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
									<FormItem className="lg:col-span-4">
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
						</div>
					</section>

					<section className="space-y-5 px-6 py-8">
						<div>
							<p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
								Project
							</p>
							<p className="mt-1 text-sm text-muted-foreground">
								Name your project and set the app root. Build settings can be
								fine-tuned after import.
							</p>
						</div>
						<div className="grid gap-5 sm:grid-cols-2">
							<FormField
								control={form.control}
								name="projectName"
								render={({ field }) => (
									<FormItem>
										<FormLabel>Project name</FormLabel>
										<FormControl>
											<Input className="h-11 bg-muted/20" {...field} />
										</FormControl>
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
						</div>
					</section>
				</div>

				<div className="flex flex-col gap-4 border-t bg-muted/10 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
					<p className="text-xs text-muted-foreground max-w-md">
						Creates the project from your repository and starts the first
						deployment.
					</p>
					<div className="flex shrink-0 justify-end gap-2">
						<Button variant="outline" asChild type="button">
							<Link href="/projects">Cancel</Link>
						</Button>
						<Button type="submit" isLoading={submitting} className="min-w-32">
							Deploy
						</Button>
					</div>
				</div>
			</form>
		</Form>
	);

	const finishFirstDeployFlow = (result: { deploymentStarted: boolean }) => {
		const projectId = preflightDeployProjectId;
		setPreflightDeployProjectId(null);
		if (!projectId) {
			return;
		}
		void router.push({
			pathname: `/project/${projectId}`,
			query: result.deploymentStarted
				? { tab: "deployments" }
				: { tab: "configuration" },
		});
	};

	return (
		<>
			{preflightDeployProjectId ? (
				<ServerlessProjectFirstDeployPreflight
					projectId={preflightDeployProjectId}
					onComplete={finishFirstDeployFlow}
				/>
			) : null}
			<DashboardPageFrame>
				<div className="border-b pb-6">
							<Button
								variant="ghost"
								size="sm"
								className="-ml-2 mb-5 h-8 gap-1.5 text-muted-foreground hover:text-foreground"
								asChild
							>
								<Link href="/projects">
									<ArrowLeft className="size-4" />
									Projects
								</Link>
							</Button>
							<div className="flex flex-col gap-5">
								<div>
									<h1 className="text-xl font-semibold tracking-tight">
										New project
									</h1>
									<p className="mt-1 text-sm text-muted-foreground">
										Connect a GitHub repository and deploy it to Tapehost.
									</p>
								</div>
								<ol
									className="flex flex-wrap items-center gap-x-1 gap-y-2 text-xs text-muted-foreground"
									aria-label="Import steps"
								>
									{steps.map((step, index) => {
										const done = index < activeStep;
										const current = index === activeStep;
										return (
											<li key={step.id} className="flex items-center gap-1">
												{index > 0 && (
													<span className="mx-1 text-border select-none">/</span>
												)}
												<span
													className={cn(
														current && "font-medium text-foreground",
														done && !current && "text-foreground/80",
													)}
												>
													{step.label}
												</span>
											</li>
										);
									})}
								</ol>
							</div>
				</div>
				<div>{pageBody}</div>
			</DashboardPageFrame>
		</>
	);
};