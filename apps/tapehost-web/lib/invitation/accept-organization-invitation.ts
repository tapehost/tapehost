import { authClient } from "@/lib/auth-client";
import { clearPendingInvitationToken } from "./pending-invitation-token";

export class AcceptOrganizationInvitationError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "AcceptOrganizationInvitationError";
	}
}

export async function acceptOrganizationInvitation(
	invitationId: string,
	organizationId?: string | null,
): Promise<{ organizationId: string | null }> {
	const trimmedId = invitationId.trim();
	if (!trimmedId) {
		throw new AcceptOrganizationInvitationError("Invitation id is required");
	}

	const { error } = await authClient.organization.acceptInvitation({
		invitationId: trimmedId,
	});

	if (error) {
		throw new AcceptOrganizationInvitationError(
			error.message ?? "Could not accept invitation",
		);
	}

	clearPendingInvitationToken();

	const orgId = organizationId?.trim() || null;
	if (orgId) {
		const { error: setActiveError } = await authClient.organization.setActive({
			organizationId: orgId,
		});
		if (setActiveError) {
			throw new AcceptOrganizationInvitationError(
				setActiveError.message ??
					"Invitation accepted but could not switch to the organization",
			);
		}
	}

	return { organizationId: orgId };
}