import { Loader2 } from "lucide-react";
import { useRouter } from "next/router";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { OnboardingLayout } from "@/components/layouts/onboarding-layout";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";
import { api } from "@/utils/api";

export default function CliLoginPage() {
	const router = useRouter();
	const code =
		typeof router.query.code === "string" ? router.query.code : "";
	const { hasConfirmedSession, sessionKnown } = useTapehostSession();
	const [done, setDone] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const confirm = api.cliDevice.confirm.useMutation();
	const authorizeStarted = useRef(false);

	useEffect(() => {
		if (!sessionKnown || !code || done) {
			return;
		}
		if (!hasConfirmedSession) {
			void router.replace({
				pathname: "/login",
				query: { returnTo: `/cli/login?code=${code}` },
			});
			return;
		}
		if (authorizeStarted.current) {
			return;
		}
		authorizeStarted.current = true;

		void (async () => {
			setError(null);
			try {
				await confirm.mutateAsync({ code });
				setDone(true);
			} catch (err) {
				authorizeStarted.current = false;
				setError(err instanceof Error ? err.message : "Authorization failed");
			}
		})();
		// eslint-disable-next-line react-hooks/exhaustive-deps -- confirm once per code+session
	}, [code, done, hasConfirmedSession, router, sessionKnown]);

	const retryAuthorize = async () => {
		if (!code || authorizeStarted.current) {
			return;
		}
		authorizeStarted.current = true;
		setError(null);
		try {
			await confirm.mutateAsync({ code });
			setDone(true);
		} catch (err) {
			authorizeStarted.current = false;
			setError(err instanceof Error ? err.message : "Authorization failed");
		}
	};

	if (!code) {
		return (
			<OnboardingLayout authNav="login">
				<p className="text-muted-foreground text-sm">Invalid CLI login link.</p>
			</OnboardingLayout>
		);
	}

	if (done) {
		return (
			<OnboardingLayout authNav="login">
				<h1 className="text-xl font-semibold">CLI linked</h1>
				<p className="text-muted-foreground mt-2 text-sm">
					You can close this tab and return to your terminal.
				</p>
			</OnboardingLayout>
		);
	}

	const busy =
		!sessionKnown ||
		(!hasConfirmedSession && sessionKnown) ||
		(hasConfirmedSession && confirm.isPending);

	return (
		<OnboardingLayout authNav="login">
			<h1 className="text-xl font-semibold">Link Tapehost CLI</h1>
			{error ? (
				<>
					<p className="text-destructive mt-4 text-sm">{error}</p>
					<div className="mt-6">
						<Button type="button" onClick={() => void retryAuthorize()}>
							Try again
						</Button>
					</div>
				</>
			) : (
				<div className="text-muted-foreground mt-6 flex items-center gap-2 text-sm">
					{busy ? <Loader2 className="size-4 animate-spin" /> : null}
					{!sessionKnown || !hasConfirmedSession
						? "Redirecting to sign in…"
						: "Linking CLI to your account…"}
				</div>
			)}
		</OnboardingLayout>
	);
}