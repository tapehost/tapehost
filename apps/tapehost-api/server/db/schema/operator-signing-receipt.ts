import { relations } from "drizzle-orm";
import { index, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { operatorWallets } from "./operator-wallet";
import { user } from "./user";

export const operatorSigningReceipts = pgTable(
	"operator_signing_receipt",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => nanoid()),
		queueId: text("queue_id").notNull(),
		deploymentId: text("deployment_id").notNull(),
		requestDigest: text("request_digest").notNull(),
		customerUserId: text("customer_user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		operatorWalletId: text("operator_wallet_id")
			.notNull()
			.references(() => operatorWallets.id, { onDelete: "cascade" }),
		operationType: text("operation_type").notNull(),
		signedTransaction: text("signed_transaction").notNull(),
		signerAddress: text("signer_address").notNull(),
		createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex("operator_signing_receipt_digest_uidx").on(table.requestDigest),
		index("operator_signing_receipt_queue_id_idx").on(table.queueId),
		index("operator_signing_receipt_customer_user_id_idx").on(table.customerUserId),
	],
);

export const operatorSigningReceiptsRelations = relations(
	operatorSigningReceipts,
	({ one }) => ({
		customer: one(user, {
			fields: [operatorSigningReceipts.customerUserId],
			references: [user.id],
		}),
		wallet: one(operatorWallets, {
			fields: [operatorSigningReceipts.operatorWalletId],
			references: [operatorWallets.id],
		}),
	}),
);