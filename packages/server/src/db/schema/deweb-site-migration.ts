import { index, pgEnum, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const dewebSiteMigrationStatus = pgEnum("deweb_site_migration_status", [
	"pending",
	"in_progress",
	"completed",
	"failed",
	"blocked",
]);

export const dewebSiteMigrations = pgTable(
	"deweb_site_migration",
	{
		id: text("id").primaryKey(),
		applicationId: text("application_id").notNull(),
		customerUserId: text("customer_user_id").notNull(),
		operatorWalletId: text("operator_wallet_id").notNull(),
		chainId: text("chain_id").notNull(),
		processorAddress: text("processor_address").notNull(),
		tokenId: text("token_id").notNull(),
		containerAddress: text("container_address").notNull(),
		legacyOwnerBefore: text("legacy_owner_before"),
		holderAfter: text("holder_after"),
		status: dewebSiteMigrationStatus("status").notNull().default("pending"),
		lastError: text("last_error"),
		txHashes: text("tx_hashes").array(),
		lockedAt: timestamp("locked_at", { withTimezone: true }),
		completedAt: timestamp("completed_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		index("deweb_site_migration_app_idx").on(table.applicationId),
		index("deweb_site_migration_status_idx").on(table.status),
	],
);

export type DewebSiteMigrationRow = typeof dewebSiteMigrations.$inferSelect;