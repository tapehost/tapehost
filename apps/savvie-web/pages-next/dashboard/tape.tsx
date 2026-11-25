import type { ReactElement } from "react";
import { useRouter } from "next/router";
import { TapeBrowser } from "@/components/dashboard/deweb/tape-browser";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";
import { DashboardPageFrame } from "@/components/layouts/dashboard-page-frame";

const TapePage = () => {
	const router = useRouter();
	const initial =
		typeof router.query.container === "string" ? router.query.container : undefined;

	return (
		<DashboardPageFrame className="min-h-[85vh]">
			<div className="space-y-1">
				<h1 className="text-2xl font-semibold tracking-tight">Tape browser</h1>
				<p className="text-sm text-muted-foreground">
					Browse static sites published to DeWEB on X Layer testnet (chain 1952).
				</p>
			</div>
			<TapeBrowser initialContainer={initial} />
		</DashboardPageFrame>
	);
};

export default TapePage;

TapePage.getLayout = (page: ReactElement) => (
	<DashboardLayout>{page}</DashboardLayout>
);