
import type { ReactElement } from "react";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";
import { ShowAuditLogs } from "@/components/proprietary/audit-logs/show-audit-logs";

const Page = () => {
	return (
		<div className="flex flex-col gap-4 w-full">
			<ShowAuditLogs />
		</div>
	);
};

export default Page;

Page.getLayout = (page: ReactElement) => {
	return <DashboardLayout metaName="Audit Logs">{page}</DashboardLayout>;
};

