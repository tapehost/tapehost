import { useRouter } from "next/router";
import { useEffect } from "react";
import { TapehostLanding } from "@/components/marketing/tapehost-landing";
import { DashboardShellSkeleton } from "@/components/shared/dashboard-shell-skeleton";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";

/** App entry: signed-in users → dashboard; signed-out → landing. */
export default function HomePage() {
	const router = useRouter();
	const { hasConfirmedSession, sessionKnown } = useTapehostSession();

	useEffect(() => {
		if (!sessionKnown || !hasConfirmedSession) {
			return;
		}
		void router.replace("/home");
	}, [hasConfirmedSession, sessionKnown, router]);

	if (!sessionKnown || hasConfirmedSession) {
		return <DashboardShellSkeleton />;
	}

	return <TapehostLanding />;
}