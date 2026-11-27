import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import { toast } from "sonner";
import { ConnectWalletLogin } from "@/components/proprietary/auth/connect-wallet-login";
import { AlertBlock } from "@/components/shared/alert-block";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export const AcceptInvitationWallet = ({
	token,
	inviteEmail,
}: {
	token: string;
	inviteEmail?: string;
}) => {
	const router = useRouter();
	const [busy, setBusy] = useState(false);

	const accept = async () => {
		setBusy(true);
		try {
			const session = await authClient.getSession();
			if (!session.data?.session) {
				toast.error("Connect your wallet and sign in before accepting.");
				return;
			}
			const { error } = await authClient.organization.acceptInvitation({
				invitationId: token,
			});
			if (error) {
				toast.error(error.message ?? "Could not accept invitation");
				return;
			}
			toast.success("Invitation accepted");
			await router.push("/home");
		} catch {
			toast.error("Could not accept invitation");
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="flex w-full flex-col gap-4">
			<AlertBlock type="info">
				<span>
					Connect your wallet to join this organization. No password is required.
					{inviteEmail ? ` Invitation sent to ${inviteEmail}.` : ""}
				</span>
			</AlertBlock>
			<ConnectWalletLogin />
			<Button type="button" onClick={accept} isLoading={busy} className="w-full">
				Accept invitation
			</Button>
			<p className="text-center text-xs text-muted-foreground">
				Already signed in?{" "}
				<Link href="/" className="text-primary underline">
					Return to sign in
				</Link>
			</p>
		</div>
	);
};