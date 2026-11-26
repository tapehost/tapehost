import { index, pgEnum, pgTable, text, timestamp, jsonb } from "drizzle-orm/pg-core";

export const deploymentPublishGasPhase = pgEnum("deployment_publish_gas_phase", [
	"preflight",
	"pre_submit",
	"completed",
	"failed_partial",
]);

export const deploymentPublishGasRecords = pgTable(
	"deployment_publish_gas",
	{
		id: text("id").primaryKey(),
		applicationId: text("application_id").notNull(),
		deploymentId: text("deployment_id"),
		customerUserId: text("customer_user_id").notNull(),
		phase: deploymentPublishGasPhase("phase").notNull(),
		estimateDigest: text("estimate_digest"),
		planJson: jsonb("plan_json"),
		estimatedMinWei: text("estimated_min_wei"),
		recommendedWei: text("recommended_wei"),
		balanceBeforeWei: text("balance_before_wei"),
		actualGasWei: text("actual_gas_wei"),
		remainingBalanceWei: text("remaining_balance_wei"),
		txHashes: text("tx_hashes").array(),
		failureReason: text("failure_reason"),
		acknowledgedRisk: text("acknowledged_risk"),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(table) => [
		index("deployment_publish_gas_app_idx").on(table.applicationId),
		index("deployment_publish_gas_dep_idx").on(table.deploymentId),
	],
);

export type DeploymentPublishGasRecord =
	typeof deploymentPublishGasRecords.$inferSelect;