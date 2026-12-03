"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ContinueWithWallet } from "@/components/proprietary/auth/continue-with-wallet";
import { EmailOtpFlow } from "@/components/proprietary/auth/email-otp-flow";
import { SignInWithGithub } from "@/components/proprietary/auth/sign-in-with-github";
import { SignInWithGoogle } from "@/components/proprietary/auth/sign-in-with-google";
import {
	readLastAuthMethod,
	type TapehostAuthMethod,
} from "@/lib/auth/last-auth-method";
import {
	AuthSignInProgressOverlay,
	AuthSignInProgressProvider,
} from "@/components/proprietary/auth/auth-sign-in-progress";
import { cn } from "@/lib/utils";
import { api } from "@/utils/api";
import { useWhitelabelingPublic } from "@/utils/hooks/use-whitelabeling";

type Variant = "login" | "signup";
type View = "chooser" | "email";

type Props = {
	variant: Variant;
	walletEnabled?: boolean;
	redirectPath?: string;
};

const AuthPanel = ({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) => (
	<div
		className={cn(
			"relative w-full rounded-2xl border border-border/80 bg-card/95 p-6 shadow-lg ring-1 ring-foreground/5 backdrop-blur-sm sm:p-8",
			className,
		)}
	>
		{children}
	</div>
);

const AuthDivider = () => (
	<div className="flex items-center gap-3">
		<span className="h-px flex-1 bg-border" />
		<span className="text-xs font-medium text-muted-foreground">
			or continue with
		</span>
		<span className="h-px flex-1 bg-border" />
	</div>
);

const AuthHeadline = ({ variant }: { variant: Variant }) => {
	if (variant === "signup") {
		return (
			<div className="flex flex-col gap-2 text-center">
				<h1 className="text-2xl font-semibold tracking-tight sm:text-[1.65rem]">
					<span className="block">Deploy on your terms</span>
					<span className="mt-1 block text-lg font-medium text-muted-foreground sm:text-xl">
						Open-source hosting for any stack.
					</span>
				</h1>
			</div>
		);
	}
	return (
		<div className="flex flex-col gap-2 text-center">
			<h1 className="text-2xl font-semibold tracking-tight sm:text-[1.65rem]">
				Welcome back
			</h1>
			<p className="text-sm text-muted-foreground">
				Manage your teams and deployments.
			</p>
		</div>
	);
};

const AuthGatewayContent = ({
	variant,
	walletEnabled = true,
	redirectPath = "/home",
}: Props) => {
	const router = useRouter();
	const { config: whitelabeling } = useWhitelabelingPublic();
	const appName = whitelabeling?.appName || "Tapehost";
	const [view, setView] = useState<View>("chooser");
	const isSignup = variant === "signup";

	useEffect(() => {
		void router.prefetch(redirectPath);
	}, [redirectPath, router]);
	const [loginEmail, setLoginEmail] = useState("");
	const lastMethod = readLastAuthMethod();
	const { data: loginProviders } = api.settings.getAuthLoginProviders.useQuery(
		undefined,
		{ staleTime: 60_000 },
	);
	const googleEnabled = loginProviders?.google === true;
	const githubEnabled = loginProviders?.github === true;
	const hasAuthMethods = googleEnabled || githubEnabled || walletEnabled;
	const showProviderDivider =
		variant === "login" && hasAuthMethods;

	const isLast = (method: TapehostAuthMethod) => lastMethod === method;

	const panelClass = cn("flex flex-col gap-6", isSignup && "text-center");

	if (view === "email") {
		return (
			<AuthPanel className={panelClass}>
				<AuthSignInProgressOverlay />
				<AuthHeadline variant={variant} />
				<EmailOtpFlow
					initialEmail={variant === "login" ? loginEmail : ""}
					redirectPath={redirectPath}
					onBack={() => setView("chooser")}
				/>
			</AuthPanel>
		);
	}

	return (
		<AuthPanel className={panelClass}>
			<AuthSignInProgressOverlay />
			<AuthHeadline variant={variant} />

			{variant === "login" ? (
				<div className="flex flex-col gap-3">
					<Input
						type="email"
						autoComplete="email"
						aria-label="Email address"
						placeholder="you@company.com"
						value={loginEmail}
						onChange={(event) => setLoginEmail(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === "Enter" && loginEmail.trim()) {
								setView("email");
							}
						}}
						className="h-11 bg-background"
					/>
					<Button
						type="button"
						className="h-11 w-full"
						disabled={!loginEmail.trim()}
						onClick={() => setView("email")}
					>
						Send sign-in code
					</Button>
				</div>
			) : null}

			{showProviderDivider ? <AuthDivider /> : null}

			{hasAuthMethods ? (
				<div className="flex w-full flex-col gap-2.5">
					{googleEnabled ? (
						<SignInWithGoogle
							lastUsed={isLast("google")}
							redirectPath={redirectPath}
						/>
					) : null}
					{githubEnabled ? (
						<SignInWithGithub
							lastUsed={isLast("github")}
							redirectPath={redirectPath}
						/>
					) : null}
					{walletEnabled ? (
						<ContinueWithWallet
							redirectPath={redirectPath}
							lastUsed={isLast("wallet")}
						/>
					) : null}
				</div>
			) : null}

			{variant === "signup" ? (
				<Button
					type="button"
					variant="link"
					className="h-auto justify-center gap-1.5 p-0 text-sm font-medium text-primary"
					onClick={() => setView("email")}
				>
					Use email instead
					<ArrowRight className="size-4" />
				</Button>
			) : null}

			{variant === "login" ? (
				<p className="text-center text-sm text-muted-foreground">
					New to {appName}?{" "}
					<Link
						href="/register"
						className="font-medium text-foreground underline-offset-4 hover:underline"
					>
						YES!
					</Link>
				</p>
			) : null}

			{variant === "signup" ? (
				<p className="text-center text-xs leading-relaxed text-muted-foreground">
					By joining, you agree to our{" "}
					<a
						href="https://tapehost.cloud"
						className="whitespace-nowrap underline underline-offset-4 hover:text-foreground"
					>
						Terms of Service
					</a>{" "}
					<span className="whitespace-nowrap">and</span>{" "}
					<a
						href="https://tapehost.cloud"
						className="whitespace-nowrap underline underline-offset-4 hover:text-foreground"
					>
						Privacy Policy
					</a>
					.
				</p>
			) : null}
		</AuthPanel>
	);
};

export const AuthGateway = (props: Props) => (
	<AuthSignInProgressProvider>
		<AuthGatewayContent {...props} />
	</AuthSignInProgressProvider>
);