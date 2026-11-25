
import type { ReactElement } from "react";
import { DeleteAccount } from "@/components/dashboard/settings/profile/delete-account";
import { ProfileForm } from "@/components/dashboard/settings/profile/profile-form";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";
import { DashboardPageFrame } from "@/components/layouts/dashboard-page-frame";

const Page = () => (
	<DashboardPageFrame>
		<ProfileForm />
		<DeleteAccount />
	</DashboardPageFrame>
);

export default Page;

Page.getLayout = (page: ReactElement) => {
	return <DashboardLayout metaName="Profile">{page}</DashboardLayout>;
};