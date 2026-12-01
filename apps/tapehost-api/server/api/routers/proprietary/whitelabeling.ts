import {
	getPublicWhitelabelingConfig,
	getWebServerSettings,
	hasValidLicense,
	IS_CLOUD,
} from "@tapehost/server";
import {
	createTRPCRouter,
	protectedProcedure,
	publicProcedure,
} from "../../trpc";

export const whitelabelingRouter = createTRPCRouter({
	get: protectedProcedure.query(async ({ ctx }) => {
		if (IS_CLOUD) {
			return null;
		}
		if (!(await hasValidLicense(ctx.session.activeOrganizationId))) {
			return null;
		}
		const settings = await getWebServerSettings();
		return settings?.whitelabelingConfig ?? null;
	}),

	getPublic: publicProcedure.query(() => getPublicWhitelabelingConfig()),
});