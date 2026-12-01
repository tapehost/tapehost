import { authClient } from "@/lib/auth-client";
import { clearPendingInvitationToken } from "./pending-invitation-token";

export class RejectOrganizationInvitationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "RejectOrganizationInvitationError";
	}
}

export async function rejectOrganizationInvitation(
	invitationId: string,
): Promise<void> {
	const trimmedId = invitationId.trim();
	if (!trimmedId) {
		throw new RejectOrganizationInvitationError("Invitation id is required");
	}

	const { error } = await authClient.organization.rejectInvitation({
		invitationId: trimmedId,
	});

	if (error) {
		throw new RejectOrganizationInvitationError(
			error.message ?? "Could not reject invitation",
		);
	}

	clearPendingInvitationToken();
}