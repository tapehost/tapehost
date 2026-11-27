
import type { ReactElement } from "react";
import { ShowDnsZones } from "@/components/dashboard/settings/dns/show-dns-zones";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";

interface Props {
	dnsProviderId: string;
}

const Page = ({ dnsProviderId }: Props) => {
	return <ShowDnsZones dnsProviderId={dnsProviderId} />;
};

export default Page;

Page.getLayout = (page: ReactElement) => {
	return <DashboardLayout metaName="DNS Providers">{page}</DashboardLayout>;
};

