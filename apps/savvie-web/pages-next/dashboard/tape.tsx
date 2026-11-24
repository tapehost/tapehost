import type { ReactElement } from "react";
import { useRouter } from "next/router";
import { TapeBrowser } from "@/components/dashboard/deweb/tape-browser";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";

const TapePage = () => {
	const router = useRouter();
	const initial =
		typeof router.query.container === "string" ? router.query.container : undefined;

	return (
		<div className="w-full p-2.5">
			<Card className="min-h-[85vh]">
				<CardHeader>
					<CardTitle>Tape browser</CardTitle>
					<CardDescription>
						Browse static sites published to DeWEB on X Layer testnet (chain 1952).
					</CardDescription>
				</CardHeader>
				<CardContent>
					<TapeBrowser initialContainer={initial} />
				</CardContent>
			</Card>
		</div>
	);
};

export default TapePage;

TapePage.getLayout = (page: ReactElement) => (
	<DashboardLayout>{page}</DashboardLayout>
);