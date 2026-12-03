import type { ReactElement } from "react";
import { ShowOperatorHub } from "@/components/dashboard/operator/show-operator-hub";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";
import { DashboardPageFrame } from "@/components/layouts/dashboard-page-frame";
import { OperatorHubSkeleton } from "@/components/shared/dashboard-skeletons";
import { api } from "@/utils/api";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const OperatorPage = () => {
	const { data: walletAuthEnabled, isPending } =
		api.settings.isWalletAuthEnabled.useQuery();

	if (isPending) {
		return (
			<DashboardPageFrame>
				<OperatorHubSkeleton />
			</DashboardPageFrame>
		);
	}

	if (!walletAuthEnabled) {
		return (
			<DashboardPageFrame>
				<p className="text-sm text-muted-foreground">
					Operator wallets are available when wallet sign-in is enabled on this
					instance.
				</p>
				<Button asChild variant="outline" className="mt-4 w-fit">
					<Link href="/home">Back to home</Link>
				</Button>
			</DashboardPageFrame>
		);
	}

	return (
		<DashboardPageFrame>
			<ShowOperatorHub />
		</DashboardPageFrame>
	);
};

export default OperatorPage;

OperatorPage.getLayout = (page: ReactElement) => (
	<DashboardLayout>{page}</DashboardLayout>
);