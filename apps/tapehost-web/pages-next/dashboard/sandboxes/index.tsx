import { Box } from "lucide-react";
import Head from "next/head";
import type { ReactElement } from "react";
import { AddSandbox } from "@/components/dashboard/sandbox/add-sandbox";
import { ShowSandboxes } from "@/components/dashboard/sandbox/show-sandboxes";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";
import { ServerFilter } from "@/components/shared/server-filter";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { api } from "@/utils/api";
import { useWhitelabeling } from "@/utils/hooks/use-whitelabeling";

const SandboxesPage = () => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { config: whitelabeling } = useWhitelabeling();
	const appName = whitelabeling?.appName || "Tapehost";

	return (
		<div className="pb-10">
			<Head>
				<title>Sandboxes | {appName}</title>
			</Head>
			<ServerFilter>
				{(serverId) => (
					<Card className="bg-sidebar p-2.5 rounded-xl w-full">
						<div className="rounded-xl bg-background shadow-md">
							<CardHeader className="flex flex-row flex-wrap justify-between items-center gap-4">
								<div className="flex flex-col gap-1">
									<CardTitle className="text-xl flex items-center gap-2">
										<Box className="size-6 text-muted-foreground" />
										Sandboxes
									</CardTitle>
									<CardDescription>
										Ephemeral containers for agents and automations.
									</CardDescription>
								</div>
								{permissions?.sandbox.create && (
									<AddSandbox serverId={serverId} />
								)}
							</CardHeader>
							<CardContent className="py-8 border-t">
								<ShowSandboxes serverId={serverId} />
							</CardContent>
						</div>
					</Card>
				)}
			</ServerFilter>
		</div>
	);
};

export default SandboxesPage;
SandboxesPage.getLayout = (page: ReactElement) => {
	return <DashboardLayout>{page}</DashboardLayout>;
};

