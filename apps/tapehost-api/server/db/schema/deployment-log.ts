import { integer, pgTable, serial, text, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { deployments } from "./deployment";

export const deploymentLog = pgTable(
	"deployment_log",
	{
		id: serial("id").primaryKey(),
		deploymentId: text("deploymentId")
			.notNull()
			.references(() => deployments.deploymentId, { onDelete: "cascade" }),
		seq: integer("seq").notNull(),
		chunk: text("chunk").notNull(),
		createdAt: text("createdAt")
			.notNull()
			.$defaultFn(() => new Date().toISOString()),
	},
	(t) => ({
		deploymentSeq: uniqueIndex("deployment_log_deployment_seq_idx").on(
			t.deploymentId,
			t.seq,
		),
	}),
);

export const deploymentLogRelations = relations(deploymentLog, ({ one }) => ({
	deployment: one(deployments, {
		fields: [deploymentLog.deploymentId],
		references: [deployments.deploymentId],
	}),
}));
