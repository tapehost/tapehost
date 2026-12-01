
import type { ReactElement } from "react";
import { ShowInvitations } from "@/components/dashboard/settings/users/show-invitations";
import { ShowUsers } from "@/components/dashboard/settings/users/show-users";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";
import { DashboardPageFrame } from "@/components/layouts/dashboard-page-frame";
import { api } from "@/utils/api";

const Page = () => {
	const { data: permissions } = api.user.getPermissions.useQuery();
	const canCreateMembers = permissions?.member.create ?? false;

	return (
		<DashboardPageFrame className="mx-auto w-full max-w-5xl gap-6 p-0 sm:p-0">
			<ShowUsers />
			{canCreateMembers && <ShowInvitations />}
		</DashboardPageFrame>
	);
};

export default Page;

Page.getLayout = (page: ReactElement) => {
	return <DashboardLayout metaName="Users">{page}</DashboardLayout>;
};