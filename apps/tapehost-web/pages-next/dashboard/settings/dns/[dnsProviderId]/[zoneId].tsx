
import type { ReactElement } from "react";
import { ShowDnsRecords } from "@/components/dashboard/settings/dns/show-dns-records";
import { DashboardLayout } from "@/components/layouts/dashboard-layout";

interface Props {
	dnsProviderId: string;
	zoneId: string;
}

const Page = ({ dnsProviderId, zoneId }: Props) => {
	return <ShowDnsRecords dnsProviderId={dnsProviderId} zoneId={zoneId} />;
};

export default Page;

Page.getLayout = (page: ReactElement) => {
	return <DashboardLayout metaName="DNS Providers">{page}</DashboardLayout>;
};

