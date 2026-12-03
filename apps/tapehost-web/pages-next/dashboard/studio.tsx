import Head from "next/head";
import type { ReactElement } from "react";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";
import { StudioBuilderWorkspace } from "@/components/studio/studio-builder-workspace";
import { useWhitelabeling } from "@/utils/hooks/use-whitelabeling";

const StudioPage = () => {
	const { config: whitelabeling } = useWhitelabeling();
	const appName = whitelabeling?.appName || "Tapehost";

	return (
		<div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden">
			<Head>
				<title>Studio | {appName}</title>
			</Head>
			<div className="flex min-h-0 flex-1 flex-col overflow-hidden">
				<StudioBuilderWorkspace appName={appName} />
			</div>
		</div>
	);
};

StudioPage.getLayout = (page: ReactElement) => (
	<DashboardLayout>{page}</DashboardLayout>
);

export default StudioPage;
