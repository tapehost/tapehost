import { Loader2 } from "lucide-react";
import { useRouter } from "next/router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { OnboardingLayout } from "@/components/layouts/onboarding-layout";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";
import { flushTapehostSignOutState } from "@/src/lib/flush-tapehost-sign-out";
import { api } from "@/utils/api";
import { useAccount, useDisconnect } from "wagmi";

function accountLabel(input: {
	email?: string | null;
	firstName?: string | null;
	lastName?: string | null;
	wallet?: string | null;
}) {
	const name = [input.firstName, input.lastName].filter(Boolean).join(" ").trim();
	if (name) {
		return name;
	}
	if (input.email?.trim()) {
		return input.email.trim();
	}
	if (input.wallet?.trim()) {
		return input.wallet.trim();
	}
	return "Your account";
}

function accountSecondary(input: {
	email?: string | null;
	displayName: string;
	wallet?: string | null;
}) {
	if (input.email?.trim() && input.displayName !== input.email.trim()) {
		return input.email.trim();
	}
	if (input.wallet?.trim()) {
		return input.wallet.trim();
	}
	return null;
}

function cliLoginReturnTo(code: string, afterFreshLogin: boolean) {
	const params = new URLSearchParams({ code });
	if (afterFreshLogin) {
		params.set("auto", "1");
	}
	return `/cli/login?${params.toString()}`;
}

export default function CliLoginPage() {
	const router = useRouter();
	const queryClient = useQueryClient();
	const utils = api.useUtils();
	const code =
		typeof router.query.code === "string" ? router.query.code : "";
	const autoLinkAfterLogin =
		router.query.auto === "1" || router.query.auto === "true";
	const { hasConfirmedSession, sessionKnown, sessionWalletAddress } =
		useTapehostSession();
	const [done, setDone] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [switchingAccount, setSwitchingAccount] = useState(false);
	const confirm = api.cliDevice.confirm.useMutation();
	const autoConfirmStarted = useRef(false);
	const { data: profile, isPending: profilePending } = api.user.get.useQuery(
		undefined,
		{ enabled: hasConfirmedSession && Boolean(code) && !autoLinkAfterLogin },
	);
	const { isConnected } = useAccount();
	const { disconnectAsync } = useDisconnect();

	const returnToAfterLogin = useMemo(
		() => (code ? cliLoginReturnTo(code, true) : "/"),
		[code],
	);

	useEffect(() => {
		if (!sessionKnown || !code || done || hasConfirmedSession) {
			return;
		}
		void router.replace({
			pathname: "/login",
			query: { returnTo: returnToAfterLogin },
		});
	}, [code, done, hasConfirmedSession, returnToAfterLogin, router, sessionKnown]);

	const linkCli = async () => {
		if (!code) {
			return;
		}
		setError(null);
		try {
			await confirm.mutateAsync({ code });
			setDone(true);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Authorization failed");
		}
	};

	useEffect(() => {
		if (!autoLinkAfterLogin || !sessionKnown || !hasConfirmedSession) {
			return;
		}
		if (!code || done || autoConfirmStarted.current) {
			return;
		}
		autoConfirmStarted.current = true;
		void linkCli();
		// eslint-disable-next-line react-hooks/exhaustive-deps -- confirm once after fresh login
	}, [autoLinkAfterLogin, code, done, hasConfirmedSession, sessionKnown]);

	const signInWithAnotherAccount = async () => {
		if (!code || switchingAccount) {
			return;
		}
		setSwitchingAccount(true);
		setError(null);
		try {
			await authClient.signOut();
			if (isConnected) {
				await disconnectAsync().catch(() => undefined);
			}
			await flushTapehostSignOutState(queryClient, utils);
			await router.replace({
				pathname: "/login",
				query: { returnTo: returnToAfterLogin },
			});
		} catch {
			setError("Could not switch accounts. Try again.");
			setSwitchingAccount(false);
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

	if (!sessionKnown || !hasConfirmedSession) {
		return (
			<OnboardingLayout authNav="login">
				<h1 className="text-xl font-semibold">Link Tapehost CLI</h1>
				<div className="text-muted-foreground mt-6 flex items-center gap-2 text-sm">
					<Loader2 className="size-4 animate-spin" />
					Redirecting to sign in…
				</div>
			</OnboardingLayout>
		);
	}

	if (autoLinkAfterLogin) {
		return (
			<OnboardingLayout authNav="login">
				<h1 className="text-xl font-semibold">Link Tapehost CLI</h1>
				{error ? (
					<>
						<p className="text-destructive mt-4 text-sm">{error}</p>
						<div className="mt-6">
							<Button type="button" onClick={() => void linkCli()}>
								Try again
							</Button>
						</div>
					</>
				) : (
					<div className="text-muted-foreground mt-6 flex items-center gap-2 text-sm">
						<Loader2 className="size-4 animate-spin" />
						Linking CLI to your account…
					</div>
				)}
			</OnboardingLayout>
		);
	}

	const user = profile?.user;
	const displayName = accountLabel({
		email: user?.email,
		firstName: user?.firstName,
		lastName: user?.lastName,
		wallet: sessionWalletAddress ?? user?.primaryWalletAddress,
	});
	const secondary = accountSecondary({
		email: user?.email,
		displayName,
		wallet: sessionWalletAddress ?? user?.primaryWalletAddress,
	});
	const initials = displayName
		.split(/\s+/)
		.map((part) => part[0])
		.join("")
		.slice(0, 2)
		.toUpperCase();

	const busy = confirm.isPending || switchingAccount;

	return (
		<OnboardingLayout authNav="login">
			<div
				className={cn(
					"w-full rounded-2xl border border-border/80 bg-card/95 p-6 shadow-lg ring-1 ring-foreground/5 backdrop-blur-sm sm:p-8",
				)}
			>
				<h1 className="text-center text-xl font-semibold">Link Tapehost CLI</h1>
				<p className="text-muted-foreground mt-2 text-center text-sm">
					Authorize the CLI running on your machine to use your Tapehost account.
				</p>

				<div className="mt-6 rounded-xl border border-border/70 bg-muted/30 p-4">
					<p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
						Signed in as
					</p>
					{profilePending ? (
						<div className="text-muted-foreground mt-3 flex items-center gap-2 text-sm">
							<Loader2 className="size-4 animate-spin" />
							Loading account…
						</div>
					) : (
						<div className="mt-3 flex items-center gap-3">
							<Avatar className="size-10">
								{user?.image ? (
									<AvatarImage src={user.image} alt="" />
								) : null}
								<AvatarFallback>{initials || "?"}</AvatarFallback>
							</Avatar>
							<div className="min-w-0 flex-1">
								<p className="truncate font-medium">{displayName}</p>
								{secondary ? (
									<p className="text-muted-foreground truncate text-sm">
										{secondary}
									</p>
								) : null}
							</div>
						</div>
					)}
				</div>

				{error ? (
					<p className="text-destructive mt-4 text-sm">{error}</p>
				) : null}

				<div className="mt-6 flex flex-col gap-3">
					<Button
						type="button"
						className="w-full"
						disabled={busy || profilePending}
						isLoading={confirm.isPending}
						onClick={() => void linkCli()}
					>
						Sign in with this account
					</Button>
					<Button
						type="button"
						variant="outline"
						className="w-full"
						disabled={busy || profilePending}
						isLoading={switchingAccount}
						onClick={() => void signInWithAnotherAccount()}
					>
						Sign in with another account
					</Button>
				</div>
			</div>
		</OnboardingLayout>
	);
}