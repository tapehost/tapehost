import { hasValidLicense } from "@tapehost/server/services/proprietary/license-key";
import { IS_SERVERLESS } from "@/server/runtime/serverless";
import { createTRPCRouter, protectedProcedure } from "../../trpc";

export const licenseKeyRouter = createTRPCRouter({
	haveValidLicenseKey: protectedProcedure.query(async ({ ctx }) => {
		if (IS_SERVERLESS) {
			return false;
		}
		return await hasValidLicense(ctx.session.activeOrganizationId);
	}),
});