import { useRouter } from "next/router";
import { useEffect } from "react";
import { DashboardShellSkeleton } from "@/components/shared/dashboard-shell-skeleton";
import { useSavvieSession } from "@/src/hooks/use-savvie-session";
import { useWalletAuthEnabled } from "@/src/hooks/use-wallet-auth-enabled";

/** App entry: signed-in users → dashboard; signed-out wallet lane → sign-in. */
export default function RootRedirect() {
	const router = useRouter();
	const walletAuthEnabled = useWalletAuthEnabled();
	const { hasSession, isPending, isFetching } = useSavvieSession();

	const sessionLoading = isPending && !hasSession && isFetching;

	useEffect(() => {
		if (sessionLoading) {
			return;
		}
		if (hasSession) {
			void router.replace("/home");
			return;
		}
		if (walletAuthEnabled) {
			void router.replace("/login");
			return;
		}
		void router.replace("/home");
	}, [hasSession, sessionLoading, router, walletAuthEnabled]);

	return <DashboardShellSkeleton />;
}