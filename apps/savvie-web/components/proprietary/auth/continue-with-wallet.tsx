"use client";

import { Wallet } from "lucide-react";
import { toast } from "sonner";
import { AuthMethodButton } from "@/components/proprietary/auth/auth-method-button";
import { formatAuthError } from "@/lib/format-auth-error";
import { writeLastAuthMethod } from "@/lib/auth/last-auth-method";
import { useAuthSignInProgress } from "@/components/proprietary/auth/auth-sign-in-progress";
import { useWalletAuthentication } from "@/src/hooks/use-wallet-authentication";

type Props = {
	redirectPath?: string;
	lastUsed?: boolean;
	autoSignInOnConnect?: boolean;
	onAuthenticated?: () => void | Promise<void>;
};

export const ContinueWithWallet = ({
	redirectPath = "/home",
	lastUsed,
	autoSignInOnConnect,
	onAuthenticated,
}: Props) => {
	const { begin, end } = useAuthSignInProgress();
	const { uiState, busy, handleConnect } = useWalletAuthentication({
		autoSignInOnConnect,
		redirectPath,
		onRedirecting: (redirecting) => {
			if (redirecting) {
				begin("Taking you to your dashboard…");
			} else {
				end();
			}
		},
		onAuthenticated: async () => {
			writeLastAuthMethod("wallet");
			await onAuthenticated?.();
		},
	});

	const onClick = () => {
		void handleConnect().catch((error) => {
			toast.error(
				formatAuthError(
					error,
					"Wallet sign-in failed. Try again or use another method.",
				),
			);
		});
	};

	const label =
		uiState === "verification_failed" || uiState === "signature_rejected"
			? "Try wallet again"
			: "Continue with Wallet";

	return (
		<AuthMethodButton
			onClick={onClick}
			isLoading={busy && uiState !== "signature_rejected"}
			lastUsed={lastUsed}
		>
			<Wallet className="size-4" />
			{label}
		</AuthMethodButton>
	);
};