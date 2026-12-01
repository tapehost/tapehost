import { db } from "@tapehost/server/db";
import { notifications } from "@tapehost/server/db/schema";
import { eq } from "drizzle-orm";
import { createTRPCRouter, withPermission } from "../trpc";

export const notificationRouter = createTRPCRouter({
	getEmailProviders: withPermission("notification", "read").query(
		async ({ ctx }) => {
			return await db.query.notifications.findMany({
				where: eq(
					notifications.organizationId,
					ctx.session.activeOrganizationId,
				),
				with: {
					email: true,
					resend: true,
				},
			});
		},
	),
});