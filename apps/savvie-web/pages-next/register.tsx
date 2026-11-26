import { useRouter } from "next/router";
import { useEffect } from "react";
import { OnboardingLayout } from "@/components/layouts/onboarding-layout";
import { WalletAuthScreen } from "@/components/proprietary/auth/wallet-auth-screen";
import { AuthPageSkeleton } from "@/components/shared/auth-page-skeleton";
import { DashboardShellSkeleton } from "@/components/shared/dashboard-shell-skeleton";
import { AlertBlock } from "@/components/shared/alert-block";
import {
	useWalletAuthEnabled,
	useWalletAuthEnabledQuery,
} from "@/src/hooks/use-wallet-auth-enabled";
import { useSavvieSession } from "@/src/hooks/use-savvie-session";

export default function RegisterPage() {
	const router = useRouter();
	const { isPending: walletSettingPending } = useWalletAuthEnabledQuery();
	const walletAuthEnabled = useWalletAuthEnabled();
	const { hasSession, isPending: sessionPending, isFetching: sessionFetching } =
		useSavvieSession();

	const sessionLoading =
		sessionPending && !hasSession && sessionFetching;

	useEffect(() => {
		if (sessionLoading) {
			return;
		}
		if (hasSession) {
			void router.replace("/home");
		}
	}, [hasSession, sessionLoading, router]);

	if (hasSession) {
		return <DashboardShellSkeleton />;
	}

	return (
		<OnboardingLayout>
			{sessionLoading || walletSettingPending ? (
				<AuthPageSkeleton />
			) : walletAuthEnabled ? (
				<WalletAuthScreen mode="register" />
			) : (
				<AlertBlock type="warning">
					Wallet registration is not enabled on this server.
				</AlertBlock>
			)}
		</OnboardingLayout>
	);
}