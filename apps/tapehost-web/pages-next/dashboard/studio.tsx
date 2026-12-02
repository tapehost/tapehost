import Head from "next/head";
import type { ReactElement } from "react";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";
import { AddGithubProvider } from "@/components/dashboard/settings/git/github/add-github-provider";
import {
	DashboardStudioWorkspace,
	type StudioPublishPayload,
} from "@/components/studio/studio-workspace";
import { StudioEmbedWelcome } from "@/components/studio/studio-embed-welcome";
import { api } from "@/utils/api";
import { useWhitelabeling } from "@/utils/hooks/use-whitelabeling";

const StudioPage = () => {
	const [publishing, setPublishing] = useState(false);
	const { data: githubProviders } = api.github.githubProviders.useQuery();
	const { refetch: refetchQuota } = api.builder.quota.useQuery();
	const publish = api.builder.publish.useMutation();
	const { config: whitelabeling } = useWhitelabeling();
	const appName = whitelabeling?.appName || "Tapehost";

	const provider = githubProviders?.[0];
	const githubId = provider?.githubId;
	const githubOwner = provider?.gitProvider?.name;

	const onPublish = useCallback(
		async (payload: StudioPublishPayload) => {
			if (!githubId || !githubOwner) {
				toast.error("Connect GitHub first");
				return;
			}
			setPublishing(true);
			try {
				const result = await publish.mutateAsync({
					githubId,
					owner: githubOwner,
					projectName: payload.projectName,
					buildPath: payload.buildPath,
					branch: payload.branch,
					files: payload.files,
				});
				toast.success(`Published ${result.repository} — deployment queued`);
				void refetchQuota();
			} catch (err) {
				toast.error(err instanceof Error ? err.message : "Publish failed");
			} finally {
				setPublishing(false);
			}
		},
		[githubId, githubOwner, publish, refetchQuota],
	);

	return (
		<div className="-mx-4 flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col lg:-mx-6">
			<Head>
				<title>Studio | {appName}</title>
			</Head>
			{(githubProviders?.length ?? 0) === 0 ? (
				<div className="shrink-0 border-b border-border bg-muted/40 px-4 py-2">
					<AddGithubProvider />
				</div>
			) : null}
			<div className="min-h-0 flex-1">
				<DashboardStudioWorkspace
					onPublish={onPublish}
					publishing={publishing}
					emptyState={
						<StudioEmbedWelcome
							appName={appName}
							logoUrl={whitelabeling?.logoUrl}
							logoLightUrl={
								whitelabeling?.loginLogoUrl ?? whitelabeling?.logoUrl
							}
						/>
					}
				/>
			</div>
		</div>
	);
};

export default StudioPage;

StudioPage.getLayout = (page: ReactElement) => (
	<DashboardLayout>{page}</DashboardLayout>
);