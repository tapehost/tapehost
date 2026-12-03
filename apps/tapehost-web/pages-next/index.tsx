import { useRouter } from "next/router";
import { useEffect } from "react";
import { TapehostLanding } from "@/components/marketing/tapehost-landing";
import { DashboardShellSkeleton } from "@/components/shared/dashboard-shell-skeleton";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";

/** App entry: signed-in users → dashboard; signed-out → landing. */
const isForcedLanding = (landing: string | string[] | undefined) =>
	landing === "1" || landing === "true";

export default function HomePage() {
	const router = useRouter();
	const { isAuthenticated, sessionKnown } = useTapehostSession();
	const forceLanding = isForcedLanding(router.query.landing);

	useEffect(() => {
		if (!sessionKnown || !isAuthenticated || forceLanding) {
			return;
		}
		void router.replace("/home");
	}, [forceLanding, isAuthenticated, sessionKnown, router]);

	if (!sessionKnown || (isAuthenticated && !forceLanding)) {
		return <DashboardShellSkeleton />;
	}

	return <TapehostLanding />;
}