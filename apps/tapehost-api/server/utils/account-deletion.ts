import {
	deleteHubSpotContactByEmail,
	deleteUserAccountData,
	findUserById,
	IS_CLOUD,
} from "@tapehost/server";
import { db } from "@/server/db";
import { organization } from "@/server/db/schema";
import { isDeliverableUserEmail } from "@/server/lib/wallet-auth/user-contact";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { cancelStripeSubscriptions } from "./billing";

export const assertSelfServiceAccountDeletionAllowed = async (ctx: {
	user: { id: string };
	session: { impersonatedBy?: string };
}) => {
	if (!IS_CLOUD) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "This feature is only available in Tapehost Cloud",
		});
	}

	if (ctx.session.impersonatedBy) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Accounts cannot be deleted while impersonating",
		});
	}

	const ownedOrganization = await db.query.organization.findFirst({
		where: eq(organization.ownerId, ctx.user.id),
		columns: { id: true },
	});
	if (!ownedOrganization) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only organization owners can delete their account",
		});
	}
};

export const deleteAccount = async (
	userId: string,
	requestedBy: string,
	options?: { requestedAt?: Date | null },
) => {
	const target = await findUserById(userId);
	const startedAt = new Date().toISOString();

	const stripe =
		IS_CLOUD && target.stripeCustomerId
			? {
					customerId: target.stripeCustomerId,
					...(await cancelStripeSubscriptions(target.stripeCustomerId)),
				}
			: null;

	const { organizationsDeleted } = await deleteUserAccountData(userId);

	const hubspot =
		IS_CLOUD && isDeliverableUserEmail(target.email)
			? await deleteHubSpotContactByEmail(target.email)
			: "skipped";

	const record = {
		userId,
		email: target.email,
		requestedBy,
		requestedAt: options?.requestedAt?.toISOString() ?? startedAt,
		startedAt,
		completedAt: new Date().toISOString(),
		organizationsDeleted,
		stripe,
		hubspot,
	};

	return record;
};
