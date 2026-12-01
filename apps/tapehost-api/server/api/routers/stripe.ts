import { IS_MANAGED_CLOUD } from "@tapehost/server/constants";
import { createTRPCRouter, protectedProcedure } from "../trpc";

export const stripeRouter = createTRPCRouter({
	getCurrentPlan: protectedProcedure.query(async () => {
		if (!IS_MANAGED_CLOUD) {
			return null;
		}
		return null;
	}),
});