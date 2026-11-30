import { CheckCircle2, Loader2, Terminal } from "lucide-react";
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

const cliPanelClass =
	"w-full max-w-md rounded-2xl border border-border/80 bg-card/95 p-6 shadow-lg ring-1 ring-foreground/5 backdrop-blur-sm sm:p-8";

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
				<div className={cliPanelClass}>
					<h1 className="text-center text-xl font-semibold">Invalid link</h1>
					<p className="text-muted-foreground mt-2 text-center text-sm leading-relaxed">
						This CLI login URL is missing a code. Run{" "}
						<code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs">
							tapehost login
						</code>{" "}
						again from your terminal.
					</p>
				</div>
			</OnboardingLayout>
		);
	}

	if (done) {
		const linkedName = profile?.user
			? accountLabel({
					email: profile.user.email,
					firstName: profile.user.firstName,
					lastName: profile.user.lastName,
					wallet: sessionWalletAddress ?? profile.user.primaryWalletAddress,
				})
			: null;

		return (
			<OnboardingLayout authNav="login">
				<div className={cliPanelClass}>
					<div className="flex flex-col items-center text-center">
						<div className="mb-5 flex size-14 items-center justify-center rounded-full bg-emerald-500/10 ring-1 ring-emerald-500/25">
							<CheckCircle2
								className="size-7 text-emerald-600 dark:text-emerald-400"
								strokeWidth={2}
								aria-hidden
							/>
						</div>
						<h1 className="text-xl font-semibold tracking-tight">
							CLI connected
						</h1>
						<p className="text-muted-foreground mt-2 text-sm leading-relaxed">
							Your terminal is authorized for this organization.
						</p>
						{linkedName ? (
							<p className="text-muted-foreground mt-1 text-xs">
								Signed in as{" "}
								<span className="text-foreground font-medium">{linkedName}</span>
							</p>
						) : null}
					</div>

					<div className="mt-8 rounded-xl border border-border/70 bg-muted/30 p-4">
						<div className="flex items-start gap-3">
							<div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-background shadow-sm ring-1 ring-border/60">
								<Terminal className="text-muted-foreground size-4" aria-hidden />
							</div>
							<div className="min-w-0 text-left">
								<p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
									Next step
								</p>
								<p className="mt-1 text-sm leading-relaxed text-foreground">
									Close this tab and switch back to your terminal.{" "}
									<code className="rounded-md bg-background/80 px-1.5 py-0.5 font-mono text-xs ring-1 ring-border/60">
										tapehost
									</code>{" "}
									will finish logging in automatically.
								</p>
							</div>
						</div>
					</div>
				</div>
			</OnboardingLayout>
		);
	}

	if (!sessionKnown || !hasConfirmedSession) {
		return (
			<OnboardingLayout authNav="login">
				<div className={cliPanelClass}>
					<h1 className="text-center text-xl font-semibold">Link Tapehost CLI</h1>
					<div className="text-muted-foreground mt-8 flex items-center justify-center gap-2 text-sm">
						<Loader2 className="size-4 animate-spin" />
						Redirecting to sign in…
					</div>
				</div>
			</OnboardingLayout>
		);
	}

	if (autoLinkAfterLogin) {
		return (
			<OnboardingLayout authNav="login">
				<div className={cliPanelClass}>
					<h1 className="text-center text-xl font-semibold">Link Tapehost CLI</h1>
					{error ? (
						<>
							<p className="text-destructive mt-6 text-center text-sm">{error}</p>
							<div className="mt-6">
								<Button
									type="button"
									className="w-full"
									onClick={() => void linkCli()}
								>
									Try again
								</Button>
							</div>
						</>
					) : (
						<div className="text-muted-foreground mt-8 flex items-center justify-center gap-2 text-sm">
							<Loader2 className="size-4 animate-spin" />
							Linking CLI to your account…
						</div>
					)}
				</div>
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
			<div className={cn(cliPanelClass)}>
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