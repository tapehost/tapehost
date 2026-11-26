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

export default function LoginPage() {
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
				<WalletAuthScreen mode="sign-in" />
			) : (
				<AlertBlock type="warning">
					Wallet sign-in is not enabled on this server. Set{" "}
					<code className="text-xs">SAVVIE_WALLET_AUTH_ENABLED=true</code> on
					savvie-api, restart the API, and ensure the web app can reach it (Vite
					proxies <code className="text-xs">/api</code> to port 4000 by default).
				</AlertBlock>
			)}
		</OnboardingLayout>
	);
}