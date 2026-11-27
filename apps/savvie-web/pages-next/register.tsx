import { useRouter } from "next/router";
import { useEffect } from "react";
import { AuthGateway } from "@/components/proprietary/auth/auth-gateway";
import { OnboardingLayout } from "@/components/layouts/onboarding-layout";
import { AuthPageSkeleton } from "@/components/shared/auth-page-skeleton";
import { useWalletAuthEnabled } from "@/src/hooks/use-wallet-auth-enabled";
import { useSavvieSession } from "@/src/hooks/use-savvie-session";

export default function RegisterPage() {
	const router = useRouter();
	const walletAuthEnabled = useWalletAuthEnabled();
	const { hasConfirmedSession, sessionKnown } = useSavvieSession();

	useEffect(() => {
		if (sessionKnown && hasConfirmedSession) {
			void router.replace("/home");
		}
	}, [hasConfirmedSession, sessionKnown, router]);

	const body =
		sessionKnown && hasConfirmedSession ? (
			<AuthPageSkeleton />
		) : (
			<AuthGateway variant="signup" walletEnabled={walletAuthEnabled} />
		);

	return (
		<OnboardingLayout authNav="signup">{body}</OnboardingLayout>
	);
}