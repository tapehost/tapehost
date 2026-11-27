import { useRouter } from "next/router";
import { useEffect } from "react";
import { DashboardShellSkeleton } from "@/components/shared/dashboard-shell-skeleton";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";
/** App entry: signed-in users → dashboard; signed-out → sign-in. */
export default function RootRedirect() {
	const router = useRouter();
	const { hasConfirmedSession, sessionKnown } = useTapehostSession();

	useEffect(() => {
		if (!sessionKnown) {
			return;
		}
		if (hasConfirmedSession) {
			void router.replace("/home");
			return;
		}
		void router.replace("/login");
	}, [hasConfirmedSession, sessionKnown, router]);

	return <DashboardShellSkeleton />;
}