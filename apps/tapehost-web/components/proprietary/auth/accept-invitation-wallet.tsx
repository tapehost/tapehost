import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import { toast } from "sonner";
import { ConnectWalletLogin } from "@/components/proprietary/auth/connect-wallet-login";
import { AlertBlock } from "@/components/shared/alert-block";
import { Button } from "@/components/ui/button";
import { acceptOrganizationInvitation } from "@/lib/invitation/accept-organization-invitation";
import { authClient } from "@/lib/auth-client";

export const AcceptInvitationWallet = ({
	token,
	inviteEmail,
	organizationId,
	organizationName,
}: {
	token: string;
	inviteEmail?: string;
	organizationId?: string;
	organizationName?: string;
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
			await acceptOrganizationInvitation(token, organizationId);
			const label = organizationName ?? "the organization";
			toast.success(`You joined ${label}`);
			await router.push("/home");
			window.location.reload();
		} catch (error) {
			const message =
				error instanceof Error ? error.message : "Could not accept invitation";
			toast.error(message);
		} finally {
			setBusy(false);
		}
	};

	const orgLabel = organizationName ?? "this organization";

	return (
		<div className="flex w-full flex-col gap-4">
			<AlertBlock type="info">
				<span>
					Connect your wallet to join <strong>{orgLabel}</strong>. No password
					is required.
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