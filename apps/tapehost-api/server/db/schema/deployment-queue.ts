import { relations } from "drizzle-orm";
import { integer, pgEnum, pgTable, text } from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { deployments } from "./deployment";

export const deploymentQueueStatus = pgEnum("deploymentQueueStatus", [
	"queued",
	"claimed",
	"done",
	"failed",
]);

/** Durable build jobs for serverless (claim with FOR UPDATE SKIP LOCKED). */
export const deploymentQueue = pgTable("deployment_queue", {
	queueId: text("queueId")
		.notNull()
		.primaryKey()
		.$defaultFn(() => nanoid()),
	status: deploymentQueueStatus("status").notNull().default("queued"),
	payload: text("payload").notNull(),
	deploymentId: text("deploymentId")
		.notNull()
		.references(() => deployments.deploymentId, { onDelete: "cascade" }),
	partitionKey: text("partitionKey").notNull(),
	createdAt: text("createdAt")
		.notNull()
		.$defaultFn(() => new Date().toISOString()),
	claimedAt: text("claimedAt"),
	dispatchedAt: text("dispatchedAt"),
	leaseExpiresAt: text("leaseExpiresAt"),
	workerId: text("workerId"),
	attempt: integer("attempt").notNull().default(0),
	lastError: text("lastError"),
});

export const deploymentQueueRelations = relations(deploymentQueue, ({ one }) => ({
	deployment: one(deployments, {
		fields: [deploymentQueue.deploymentId],
		references: [deployments.deploymentId],
	}),
}));