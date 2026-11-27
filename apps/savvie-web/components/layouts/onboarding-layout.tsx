import Link from "next/link";
import type React from "react";
import { useWhitelabelingPublic } from "@/utils/hooks/use-whitelabeling";
import { Logo } from "../shared/logo";
import { Button } from "../ui/button";

interface Props {
	children: React.ReactNode;
	authNav?: "login" | "signup";
}

/** Auth shell: soft gradient backdrop, header, centered panel slot. */
export const OnboardingLayout = ({ children, authNav }: Props) => {
	const { config: whitelabeling } = useWhitelabelingPublic();
	const appName = whitelabeling?.appName || "Savvie";
	const logoUrl =
		whitelabeling?.loginLogoUrl || whitelabeling?.logoUrl || undefined;
	const logoLightUrl =
		whitelabeling?.loginLogoLightUrl ||
		whitelabeling?.logoLightUrl ||
		undefined;

	return (
		<div className="relative isolate flex min-h-svh w-full flex-col overflow-hidden bg-background">
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 bg-gradient-to-b from-secondary/50 via-background to-background dark:from-secondary/25"
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
			/>
			<div
				aria-hidden
				className="pointer-events-none absolute -bottom-32 right-0 size-96 rounded-full bg-muted blur-3xl"
			/>

			<header className="relative z-10 flex items-center justify-between px-5 py-5 sm:px-8">
				<Link
					href="/"
					className="inline-flex items-center gap-2.5 text-foreground"
				>
					<Logo
						className="size-7"
						logoUrl={logoUrl}
						logoLightUrl={logoLightUrl}
					/>
					<span className="text-sm font-semibold tracking-tight">{appName}</span>
				</Link>
				{authNav === "login" ? (
					<Button variant="secondary" size="sm" className="rounded-full" asChild>
						<Link href="/register">Sign up</Link>
					</Button>
				) : null}
				{authNav === "signup" ? (
					<Button variant="secondary" size="sm" className="rounded-full" asChild>
						<Link href="/login">Log in</Link>
					</Button>
				) : null}
			</header>

			<main className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 pb-10 sm:px-8">
				<div className="w-full max-w-md">{children}</div>
			</main>

			{authNav === "signup" ? (
				<p className="relative z-10 px-5 pb-8 text-center text-xs text-muted-foreground">
					Sites on-chain
				</p>
			) : null}

			{authNav === "login" ? (
				<footer className="relative z-10 flex items-center justify-center gap-4 px-5 pb-8 text-xs text-muted-foreground">
					<a
						href="https://savvie.cloud"
						className="whitespace-nowrap transition-colors hover:text-foreground"
					>
						Terms
					</a>
					<span className="text-border">·</span>
					<a
						href="https://savvie.cloud"
						className="whitespace-nowrap transition-colors hover:text-foreground"
					>
						Privacy Policy
					</a>
				</footer>
			) : null}
		</div>
	);
};