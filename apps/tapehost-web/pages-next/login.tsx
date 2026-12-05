import { TAPEHOST_API_ORIGIN } from "@/lib/tapehost-public-links";
import { useRouter } from "next/router";
import { useEffect, useMemo } from "react";
import { AuthGateway } from "@/components/proprietary/auth/auth-gateway";
import { safeReturnToPath } from "@/lib/auth/safe-return-to";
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
	const redirectPath = useMemo(
		() => safeReturnToPath(router.query.returnTo),
		[router.query.returnTo],
	);

	useEffect(() => {
		if (sessionKnown && hasConfirmedSession) {
			void router.replace(redirectPath);
		}
	}, [hasConfirmedSession, redirectPath, sessionKnown, router]);

	if (sessionKnown && hasConfirmedSession) {
		return (
			<OnboardingLayout authNav="login">
				<AuthPageSkeleton />
			</OnboardingLayout>
		);
	}

	return (
		<OnboardingLayout authNav="login">
			<AuthGateway
				variant="login"
				walletEnabled={walletAuthEnabled}
				redirectPath={redirectPath}
			/>
			{settingsUnreachable ? (
				<AlertBlock type="warning" className="mt-4">
					Could not reach the API. Wallet, Google, and GitHub sign-in need a
					working <code className="text-xs">/api</code> backend—check{" "}
					<code className="text-xs">{new URL(TAPEHOST_API_ORIGIN).host}</code> and
					Vercel <code className="text-xs">tapehost-api</code> deploys.
				</AlertBlock>
			) : null}
		</OnboardingLayout>
	);
}