import { format } from "date-fns";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GithubIcon } from "@/components/icons/data-tools-icons";
import { Button } from "@/components/ui/button";
import { CardContent } from "@/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { buildGithubSetupState } from "@tapehost/server/utils/github-setup-state";
import { api } from "@/utils/api";
import { DEFAULT_GITHUB_URL, resolveGithubBaseUrl } from "@/utils/github-utils";

type AddGithubProviderProps = {
	/** Platform GitHub App: connect on click without opening a dialog. */
	direct?: boolean;
	/** Inline link style when already connected (import screen). */
	compact?: boolean;
	/** Relative path to open after GitHub App installation completes. */
	returnTo?: string;
};

export const AddGithubProvider = ({
	direct = false,
	compact = false,
	returnTo,
}: AddGithubProviderProps) => {
	const [isOpen, setIsOpen] = useState(false);
	const { data: activeOrganization } = api.organization.active.useQuery();
	const { data: session } = api.user.session.useQuery();
	const { data: publicAppUrl } = api.github.publicAppUrl.useQuery();
	const { data: platformGithub } = api.github.platformGithub.useQuery();
	const utils = api.useUtils();
	const connectPlatform = api.github.connectPlatformGithub.useMutation();
	const syncInstallation = api.github.syncPlatformInstallation.useMutation();

	const [manifest, setManifest] = useState("");
	const [isOrganization, setIsOrganization] = useState(false);
	const [organizationName, setOrganization] = useState("");
	const [githubUrl, setGithubUrl] = useState(DEFAULT_GITHUB_URL);

	const { baseUrl, error: githubUrlError } = resolveGithubBaseUrl(githubUrl);

	const randomString = () => Math.random().toString(36).slice(2, 8);

	const usePlatformApp = Boolean(platformGithub?.platformAppConfigured);
	const { data: linkedProviders } = api.github.githubProviders.useQuery(
		undefined,
		{ enabled: direct && usePlatformApp },
	);

	const manifestOrigin = publicAppUrl?.webhookUrlValid
		? publicAppUrl.publicUrl
		: null;
	const showManifestFlow = !platformGithub?.platformAppConfigured;

	useEffect(() => {
		if (!manifestOrigin || !showManifestFlow) {
			return;
		}

		const manifest = JSON.stringify(
			{
				redirect_url: `${manifestOrigin}/api/providers/github/setup?organizationId=${activeOrganization?.id ?? ""}&userId=${session?.user?.id ?? ""}&githubUrl=${encodeURIComponent(baseUrl)}`,
				name: `Tapehost-${format(new Date(), "yyyy-MM-dd")}-${randomString()}`,
				url: manifestOrigin,
				hook_attributes: {
					url: `${manifestOrigin}/api/deploy/github`,
				},
				callback_urls: [
					`${manifestOrigin}/api/auth/callback/github`,
					`${manifestOrigin}/api/providers/github/setup`,
				],
				public: false,
				request_oauth_on_install: true,
				default_permissions: {
					contents: "read",
					metadata: "read",
					emails: "read",
					pull_requests: "write",
				},
				default_events: ["pull_request", "push"],
			},
			null,
			4,
		);

		setManifest(manifest);
	}, [
		activeOrganization?.id,
		session?.user?.id,
		baseUrl,
		manifestOrigin,
		showManifestFlow,
	]);

	const resumeInstallUrl =
		platformGithub?.pendingGithubId &&
		platformGithub.appSlug &&
		platformGithub.platformConnectAllowed
			? `https://github.com/apps/${platformGithub.appSlug}/installations/new?state=${encodeURIComponent(buildGithubSetupState(platformGithub.pendingGithubId, returnTo))}`
			: null;

	const connectDisabled =
		!platformGithub?.platformConnectAllowed || connectPlatform.isPending;

	const hasLinkedGithub = (linkedProviders?.length ?? 0) > 0;
	const showPendingInstall =
		Boolean(resumeInstallUrl) && !hasLinkedGithub && usePlatformApp;

	const syncExistingInstallation = () => {
		syncInstallation.mutate(undefined, {
			onSuccess: (data) => {
				if (!data.alreadyLinked) {
					toast.success("GitHub installation linked to Tapehost");
				}
				void utils.github.githubProviders.invalidate();
				void utils.github.platformGithub.invalidate();
				void utils.gitProvider.getAll.invalidate();
			},
			onError: (error) => {
				toast.error(error.message);
			},
		});
	};

	const startPlatformConnect = (additionalInstallation?: boolean) => {
		connectPlatform.mutate(
			{
				...(additionalInstallation ? { additionalInstallation: true } : {}),
				...(returnTo ? { returnTo } : {}),
			},
			{
				onSuccess: (data) => {
					if (data.alreadyConnected) {
						void utils.github.githubProviders.invalidate();
						void utils.github.platformGithub.invalidate();
						void utils.gitProvider.getAll.invalidate();
						return;
					}
					if (data.installUrl) {
						window.location.href = data.installUrl;
					}
				},
			},
		);
	};

	if (direct && usePlatformApp) {
		if (compact && hasLinkedGithub) {
			return (
				<Button
					type="button"
					variant="link"
					className="h-auto p-0 text-sm font-normal"
					disabled={connectDisabled}
					isLoading={connectPlatform.isPending}
					onClick={() => startPlatformConnect(true)}
				>
					Add another GitHub account or organization
				</Button>
			);
		}

		return (
			<div className="flex flex-col items-center gap-3">
				{publicAppUrl?.hint && (
					<p className="max-w-md text-center text-sm text-destructive">
						{publicAppUrl.hint}
					</p>
				)}
				{showPendingInstall && (
					<p className="max-w-md text-center text-sm text-muted-foreground">
						If you already installed the Tapehost GitHub App, link that
						installation below instead of starting over on GitHub.
					</p>
				)}
				<div className="flex flex-wrap items-center justify-center gap-2">
					{showPendingInstall && (
						<>
							<Button
								type="button"
								variant="outline"
								disabled={syncInstallation.isPending}
								isLoading={syncInstallation.isPending}
								onClick={syncExistingInstallation}
							>
								Link existing installation
							</Button>
							<Button variant="outline" asChild>
								<a href={resumeInstallUrl!}>Resume on GitHub</a>
							</Button>
						</>
					)}
					{hasLinkedGithub ? (
						<Button
							variant="outline"
							className="gap-2"
							disabled={connectDisabled}
							isLoading={connectPlatform.isPending}
							onClick={() => startPlatformConnect(true)}
						>
							<GithubIcon className="size-4 text-current fill-current" />
							Add GitHub account
						</Button>
					) : (
						<Button
							className="gap-2"
							disabled={connectDisabled}
							isLoading={connectPlatform.isPending}
							onClick={() => startPlatformConnect()}
						>
							<GithubIcon className="size-4 text-current fill-current" />
							Connect GitHub
						</Button>
					)}
				</div>
			</div>
		);
	}

	if (direct && !usePlatformApp) {
		return (
			<div className="flex max-w-md flex-col items-center gap-3 text-center">
				<p className="text-sm text-muted-foreground">
					Platform GitHub is not configured on the server. Set{" "}
					<code className="text-xs">TAPEHOST_GITHUB_*</code> and{" "}
					<code className="text-xs">TAPEHOST_PUBLIC_URL</code>, then restart the
					API.
				</p>
				{publicAppUrl?.hint && (
					<p className="text-sm text-destructive">{publicAppUrl.hint}</p>
				)}
				<Button disabled className="gap-2">
					<GithubIcon className="size-4 text-current fill-current" />
					Connect GitHub
				</Button>
			</div>
		);
	}

	return (
		<Dialog open={isOpen} onOpenChange={setIsOpen}>
			<DialogTrigger asChild>
				<Button variant="secondary" className="flex items-center space-x-1">
					<GithubIcon className="text-current fill-current" />
					<span>Github</span>
				</Button>
			</DialogTrigger>
			<DialogContent className="sm:max-w-2xl ">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2">
						Github Provider <GithubIcon className="size-5" />
					</DialogTitle>
				</DialogHeader>

				<div id="hook-form-add-project" className="grid w-full gap-1">
					<CardContent className="p-0">
						<div className="flex flex-col ">
							{usePlatformApp ? (
								<>
									<p className="text-muted-foreground text-sm">
										Install the Tapehost GitHub App on your GitHub user or
										organization. You do not create a separate app—credentials
										are managed by the platform.
									</p>
									{publicAppUrl?.hint && (
										<p className="text-destructive mt-3 text-sm">
											{publicAppUrl.hint}
										</p>
									)}
									<div className="mt-4 flex justify-end gap-2">
										{resumeInstallUrl && !hasLinkedGithub && (
											<Button
												type="button"
												variant="outline"
												disabled={syncInstallation.isPending}
												isLoading={syncInstallation.isPending}
												onClick={syncExistingInstallation}
											>
												Link existing installation
											</Button>
										)}
										{resumeInstallUrl && !hasLinkedGithub && (
											<Button variant="outline" asChild>
												<a href={resumeInstallUrl}>Resume on GitHub</a>
											</Button>
										)}
										<Button
											disabled={connectDisabled}
											onClick={startPlatformConnect}
										>
											Connect GitHub
										</Button>
									</div>
								</>
							) : (
								<>
									<p className="text-muted-foreground text-sm">
										{platformGithub?.serverless
											? "Configure TAPEHOST_GITHUB_* on the server for the shared GitHub App, or use the self-hosted flow below."
											: "To integrate GitHub, create and install a GitHub App. Webhook URLs must use a public base URL, not the address in your browser (e.g. not 0.0.0.0)."}
									</p>
									{publicAppUrl?.hint && (
										<p className="text-destructive mt-3 text-sm">
											{publicAppUrl.hint}
										</p>
									)}
									<div className="mt-4 flex flex-col gap-4">
										<div className="flex flex-col gap-2">
											<span className="text-sm">GitHub URL</span>
											<Input
												placeholder={DEFAULT_GITHUB_URL}
												value={githubUrl}
												onChange={(e) => setGithubUrl(e.target.value)}
											/>
											<span className="text-muted-foreground text-xs">
												Leave as is for github.com. For GitHub Enterprise, use
												your instance URL.
											</span>
											{githubUrlError && (
												<span className="text-destructive text-xs">
													{githubUrlError}
												</span>
											)}
										</div>

										<div className="flex flex-row gap-4">
											<span>Organization?</span>
											<Switch
												checked={isOrganization}
												onCheckedChange={(checked) =>
													setIsOrganization(checked)
												}
											/>
										</div>

										{isOrganization && (
											<Input
												required
												placeholder="Organization name"
												onChange={(e) => setOrganization(e.target.value)}
											/>
										)}
									</div>
									<form
										action={
											isOrganization
												? `${baseUrl}/organizations/${organizationName}/settings/apps/new?state=gh_init:${activeOrganization?.id}:${session?.user?.id ?? ""}`
												: `${baseUrl}/settings/apps/new?state=gh_init:${activeOrganization?.id}:${session?.user?.id ?? ""}`
										}
										method="post"
									>
										<input
											type="text"
											name="manifest"
											id="manifest"
											defaultValue={manifest}
											className="invisible"
										/>
										<br />

										<div className="flex w-full items-center justify-between">
											<a
												href={
													isOrganization && organizationName
														? `${baseUrl}/organizations/${organizationName}/settings/installations`
														: `${baseUrl}/settings/installations`
												}
												className={`text-muted-foreground text-sm hover:underline duration-300
											 ${
													isOrganization && !organizationName
														? "pointer-events-none opacity-50"
														: ""
}`}
												target="_blank"
												rel="noopener noreferrer"
											>
												Unsure if you already have an app?
											</a>
											<Button
												disabled={
													!!githubUrlError ||
													(isOrganization && organizationName.length < 1) ||
													!manifestOrigin
												}
												type="submit"
												className="self-end"
											>
												Create GitHub App
											</Button>
										</div>
									</form>
								</>
							)}
						</div>
					</CardContent>
				</div>
			</DialogContent>
		</Dialog>
	);
};