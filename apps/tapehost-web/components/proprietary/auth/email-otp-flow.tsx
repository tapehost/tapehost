"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/router";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuthSignInProgress } from "@/components/proprietary/auth/auth-sign-in-progress";
import { AlertBlock } from "@/components/shared/alert-block";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { completeSignInNavigation } from "@/lib/auth/complete-sign-in";
import { writeLastAuthMethod } from "@/lib/auth/last-auth-method";
import { formatAuthError } from "@/lib/format-auth-error";

type Step = "email" | "otp";

type Props = {
	initialEmail?: string;
	redirectPath?: string;
	onBack?: () => void;
	showBack?: boolean;
};

const RESEND_COOLDOWN_SEC = 60;

export const EmailOtpFlow = ({
	initialEmail = "",
	redirectPath = "/home",
	onBack,
	showBack = true,
}: Props) => {
	const router = useRouter();
	const queryClient = useQueryClient();
	const { begin, end } = useAuthSignInProgress();
	const [step, setStep] = useState<Step>(initialEmail ? "otp" : "email");
	const [email, setEmail] = useState(initialEmail);
	const [otp, setOtp] = useState("");
	const [sending, setSending] = useState(false);
	const [verifying, setVerifying] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [resendIn, setResendIn] = useState(0);
	const sentInitialRef = useRef(false);

	useEffect(() => {
		const trimmed = initialEmail.trim();
		if (!trimmed || sentInitialRef.current) {
			return;
		}
		sentInitialRef.current = true;
		setEmail(trimmed);
		setStep("otp");
		void (async () => {
			setSending(true);
			setError(null);
			try {
				const { error: sendError } =
					await authClient.emailOtp.sendVerificationOtp({
						email: trimmed,
						type: "sign-in",
					});
				if (sendError) {
					setStep("email");
					setError(formatAuthError(sendError, "Could not send sign-in code."));
					return;
				}
				setResendIn(RESEND_COOLDOWN_SEC);
				toast.message("Check your inbox for a sign-in code.");
			} finally {
				setSending(false);
			}
		})();
	}, [initialEmail]);

	useEffect(() => {
		if (resendIn <= 0) return;
		const timer = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
		return () => window.clearTimeout(timer);
	}, [resendIn]);

	const sendCode = useCallback(async () => {
		const trimmed = email.trim();
		if (!trimmed) {
			setError("Enter your email address.");
			return;
		}
		setSending(true);
		setError(null);
		try {
			const { error: sendError } = await authClient.emailOtp.sendVerificationOtp({
				email: trimmed,
				type: "sign-in",
			});
			if (sendError) {
				setError(formatAuthError(sendError, "Could not send sign-in code."));
				return;
			}
			setStep("otp");
			setResendIn(RESEND_COOLDOWN_SEC);
			toast.message("Check your inbox for a sign-in code.");
		} finally {
			setSending(false);
		}
	}, [email]);

	const verifyCode = async () => {
		const trimmedEmail = email.trim();
		const code = otp.trim();
		if (!code) {
			setError("Enter the code from your email.");
			return;
		}
		setVerifying(true);
		setError(null);
		try {
			const { error: signInError } = await authClient.signIn.emailOtp({
				email: trimmedEmail,
				otp: code,
			});
			if (signInError) {
				setError(formatAuthError(signInError, "That code is invalid or expired."));
				return;
			}
			writeLastAuthMethod("email");
			toast.success("Signed in");
			begin("Taking you to your dashboard…");
			await completeSignInNavigation(queryClient, router, redirectPath);
			end();
		} catch {
			end();
		} finally {
			setVerifying(false);
		}
	};

	if (step === "email") {
		return (
			<div className="flex w-full flex-col gap-4">
				{showBack && onBack ? (
					<Button type="button" variant="ghost" className="w-fit px-0" onClick={onBack}>
						<ArrowLeft className="size-4" />
						Back
					</Button>
				) : null}
				<Input
					id="auth-email"
					type="email"
					autoComplete="email"
					aria-label="Email address"
					placeholder="you@company.com"
					value={email}
					onChange={(event) => setEmail(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === "Enter") {
							void sendCode();
						}
					}}
				/>
				{error ? <AlertBlock type="error">{error}</AlertBlock> : null}
				<Button type="button" className="w-full" isLoading={sending} onClick={sendCode}>
					Continue with Email
				</Button>
			</div>
		);
	}

	return (
		<div className="flex w-full flex-col gap-4">
			{showBack ? (
				<Button
					type="button"
					variant="ghost"
					className="w-fit px-0"
					onClick={() => {
						if (onBack && !initialEmail) {
							onBack();
							return;
						}
						setStep("email");
						setOtp("");
						setError(null);
					}}
				>
					<ArrowLeft className="size-4" />
					Back
				</Button>
			) : null}
			<p className="text-sm text-muted-foreground">
				We sent a sign-in code to <span className="font-medium text-foreground">{email.trim()}</span>.
			</p>
			<Input
					id="auth-otp"
					type="text"
					inputMode="numeric"
					autoComplete="one-time-code"
					aria-label="Verification code"
					placeholder="Enter 6-digit code"
					maxLength={8}
					value={otp}
					onChange={(event) => setOtp(event.target.value.replace(/\s/g, ""))}
					onKeyDown={(event) => {
						if (event.key === "Enter") {
							void verifyCode();
						}
					}}
					className="h-11 bg-background text-center tracking-widest"
				/>
			{error ? <AlertBlock type="error">{error}</AlertBlock> : null}
			<Button
				type="button"
				className="h-11 w-full"
				isLoading={verifying}
				onClick={verifyCode}
			>
				Verify and continue
			</Button>
			<Button
				type="button"
				variant="ghost"
				className="w-full"
				disabled={resendIn > 0 || sending}
				isLoading={sending}
				onClick={sendCode}
			>
				{resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend code"}
			</Button>
		</div>
	);
};