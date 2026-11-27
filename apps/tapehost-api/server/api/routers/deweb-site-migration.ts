import {
	backfillDewebSiteMigrationRecords,
	listDewebSiteMigrationStatuses,
	reconcileDewebSiteMigration,
} from "@tapehost/server/lib/operator-migration/service";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { adminProcedure, createTRPCRouter } from "../trpc";

export const dewebSiteMigrationRouter = createTRPCRouter({
	list: adminProcedure.query(async () => listDewebSiteMigrationStatuses()),

	backfill: adminProcedure.mutation(async () => {
		const created = await backfillDewebSiteMigrationRecords();
		return { created };
	}),

	reconcile: adminProcedure
		.input(z.object({ applicationId: z.string().min(1) }))
		.mutation(async ({ input }) => {
			try {
				return await reconcileDewebSiteMigration(input.applicationId);
			} catch (err) {
				const message = err instanceof Error ? err.message : "reconcile failed";
				throw new TRPCError({ code: "BAD_REQUEST", message });
			}
		}),
});