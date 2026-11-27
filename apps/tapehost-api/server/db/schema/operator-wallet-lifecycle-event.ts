import { relations } from "drizzle-orm";
import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { operatorWallets } from "./operator-wallet";
import { user } from "./user";

export const operatorWalletLifecycleEvents = pgTable(
	"operator_wallet_lifecycle_event",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => nanoid()),
		operatorWalletId: text("operator_wallet_id").references(() => operatorWallets.id, {
			onDelete: "cascade",
		}),
		customerUserId: text("customer_user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		eventType: text("event_type").notNull(),
		actorUserId: text("actor_user_id").references(() => user.id, {
			onDelete: "set null",
		}),
		detail: text("detail"),
		createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
	},
	(table) => [
		index("operator_wallet_lifecycle_event_wallet_id_idx").on(table.operatorWalletId),
		index("operator_wallet_lifecycle_event_customer_user_id_idx").on(
			table.customerUserId,
		),
		index("operator_wallet_lifecycle_event_created_at_idx").on(table.createdAt),
	],
);

export const operatorWalletLifecycleEventsRelations = relations(
	operatorWalletLifecycleEvents,
	({ one }) => ({
		wallet: one(operatorWallets, {
			fields: [operatorWalletLifecycleEvents.operatorWalletId],
			references: [operatorWallets.id],
		}),
		customer: one(user, {
			fields: [operatorWalletLifecycleEvents.customerUserId],
			references: [user.id],
		}),
		actor: one(user, {
			fields: [operatorWalletLifecycleEvents.actorUserId],
			references: [user.id],
		}),
	}),
);