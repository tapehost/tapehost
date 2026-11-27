import { useRouter } from "next/router";
import { useEffect } from "react";
import { AuthGateway } from "@/components/proprietary/auth/auth-gateway";
import { OnboardingLayout } from "@/components/layouts/onboarding-layout";
import { AuthPageSkeleton } from "@/components/shared/auth-page-skeleton";
import { AlertBlock } from "@/components/shared/alert-block";
import {
	useWalletAuthEnabled,
	useWalletAuthEnabledQuery,
} from "@/src/hooks/use-wallet-auth-enabled";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";

export default function LoginPage() {
	const router = useRouter();
	const walletAuthEnabled = useWalletAuthEnabled();
	const { isError: settingsUnreachable } = useWalletAuthEnabledQuery();
	const { hasConfirmedSession, sessionKnown } = useTapehostSession();

	useEffect(() => {
		if (sessionKnown && hasConfirmedSession) {
			void router.replace("/home");
		}
	}, [hasConfirmedSession, sessionKnown, router]);

	if (sessionKnown && hasConfirmedSession) {
		return (
			<OnboardingLayout authNav="login">
				<AuthPageSkeleton />
			</OnboardingLayout>
		);
	}

	return (
		<OnboardingLayout authNav="login">
			<AuthGateway variant="login" walletEnabled={walletAuthEnabled} />
			{settingsUnreachable ? (
				<AlertBlock type="warning" className="mt-4">
					Could not reach the API. Start the stack with{" "}
					<code className="text-xs">pnpm stack:dev</code> (port 4000).
				</AlertBlock>
			) : null}
		</OnboardingLayout>
	);
}