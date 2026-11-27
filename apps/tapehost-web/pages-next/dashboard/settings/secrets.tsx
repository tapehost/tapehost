
import type { ReactElement } from "react";
import { ShowVaultProviders } from "@/components/dashboard/settings/vault/show-vault-providers";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";

const Page = () => {
	return (
		<div className="flex flex-col gap-4 w-full">
			<ShowVaultProviders />
		</div>
	);
};

export default Page;

Page.getLayout = (page: ReactElement) => {
	return <DashboardLayout metaName="Secrets">{page}</DashboardLayout>;
};

