import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { IS_SERVERLESS } from "@tapehost/server/runtime/serverless";
import { confirmCliDevice } from "@/server/services/cli-device-auth";
import { createTRPCRouter, protectedProcedure } from "../trpc";

export const cliDeviceRouter = createTRPCRouter({
	confirm: protectedProcedure
		.input(z.object({ code: z.string().min(4).max(64) }))
		.mutation(async ({ input, ctx }) => {
			const organizationId = ctx.session.activeOrganizationId?.trim() ?? "";
			if (!organizationId && !IS_SERVERLESS) {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: "No active organization",
				});
			}
			try {
				await confirmCliDevice(input.code.trim(), ctx.user.id, organizationId);
				return { ok: true as const };
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message:
						error instanceof Error ? error.message : "CLI authorization failed",
				});
			}
		}),
});