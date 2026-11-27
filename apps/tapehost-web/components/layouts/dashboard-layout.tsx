import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect } from "react";
import { api } from "@/utils/api";
import { useWhitelabeling } from "@/utils/hooks/use-whitelabeling";
import {
	OperatorFundingModalHost,
	OperatorFundingProvider,
} from "@/components/dashboard/operator/operator-funding-ux";
import { OperatorProvisioningGate } from "@/components/dashboard/operator/operator-provisioning-gate";
import { WalletProfileOnboardingDialog } from "@/components/dashboard/onboarding/wallet-profile-onboarding-dialog";
import { ImpersonationBar } from "@/components/dashboard/impersonation/impersonation-bar";
import { useHubSpotChat } from "@/components/shared/analytics";
import Page from "./side";

interface Props {
	children: React.ReactNode;
	metaName?: string;
}

export const DashboardLayout = ({ children, metaName }: Props) => {
	const router = useRouter();
	const { data: haveRootAccess } = api.user.haveRootAccess.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { config: whitelabeling } = useWhitelabeling();
	const appName = whitelabeling?.appName || "Tapehost";
	const { data: currentPlan } = api.stripe.getCurrentPlan.useQuery(undefined, {
		enabled: isCloud === true,
		refetchOnWindowFocus: false,
		refetchOnMount: false,
		refetchOnReconnect: false,
	});

	const isChatEnabled = isCloud === true && currentPlan === "startup";
	useHubSpotChat(isChatEnabled);

	const { data: onboardingStatus } = api.project.onboardingStatus.useQuery();
	const onSettingsRoute = router.pathname === "/profile";
	const shouldRedirectToOnboarding =
		router.pathname !== "/home" &&
		!onSettingsRoute &&
		onboardingStatus?.shouldShowOnboarding === true;

	useEffect(() => {
		if (shouldRedirectToOnboarding) {
			router.replace("/home");
		}
	}, [shouldRedirectToOnboarding, router]);

	return (
		<OperatorProvisioningGate>
			<OperatorFundingProvider>
				{metaName && (
					<Head>
						<title>
							{metaName} | {appName}
						</title>
					</Head>
				)}
				<Page>{children}</Page>
				<OperatorFundingModalHost />
				<WalletProfileOnboardingDialog />
				{haveRootAccess === true && <ImpersonationBar />}
			</OperatorFundingProvider>
		</OperatorProvisioningGate>
	);
};
