import { relations, sql } from "drizzle-orm";
import {
	index,
	integer,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import {
	OPERATOR_WALLET_STATUS_ACTIVE,
} from "../../constants/operator-wallet";
import { user } from "./user";

export const operatorWallets = pgTable(
	"operator_wallet",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => nanoid()),
		customerUserId: text("customer_user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		operatorAddress: text("operator_address").notNull(),
		encryptedPrivateKey: text("encrypted_private_key").notNull(),
		encryptionProvider: text("encryption_provider").notNull(),
		encryptionKeyId: text("encryption_key_id"),
		encryptionFormatVersion: integer("encryption_format_version").notNull(),
		chainId: integer("chain_id").notNull(),
		status: text("status").notNull().default(OPERATOR_WALLET_STATUS_ACTIVE),
		createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
		updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex("operator_wallet_customer_user_id_active_uidx")
			.on(table.customerUserId)
			.where(sql`${table.status} = 'active'`),
		uniqueIndex("operator_wallet_operator_address_uidx").on(table.operatorAddress),
		index("operator_wallet_customer_user_id_idx").on(table.customerUserId),
	],
);

export const operatorWalletsRelations = relations(operatorWallets, ({ one }) => ({
	customer: one(user, {
		fields: [operatorWallets.customerUserId],
		references: [user.id],
	}),
}));