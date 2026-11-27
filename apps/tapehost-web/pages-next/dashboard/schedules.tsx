import type { ReactElement } from "react";
import { ShowSchedules } from "@/components/dashboard/application/schedules/show-schedules";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";
import { ServerFilter } from "@/components/shared/server-filter";
import { Card } from "@/components/ui/card";

function SchedulesPage() {
	return (
		<ServerFilter>
			{(serverId) => (
				<div className="w-full">
					<Card className="h-full bg-sidebar p-2.5 rounded-xl w-full min-h-[45vh]">
						<ShowSchedules
							scheduleType={serverId ? "server" : "tapehost-server"}
							id={serverId ?? "tapehost-server"}
						/>
					</Card>
				</div>
			)}
		</ServerFilter>
	);
}
export default SchedulesPage;

SchedulesPage.getLayout = (page: ReactElement) => {
	return <DashboardLayout>{page}</DashboardLayout>;
};

