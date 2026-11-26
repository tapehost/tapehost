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
import { applications } from "./application";
import { user } from "./user";

export const OPERATOR_DELEGATION_STATE_PENDING = "pending" as const;
export const OPERATOR_DELEGATION_STATE_ACTIVE = "active" as const;
export const OPERATOR_DELEGATION_STATE_EXPIRED = "expired" as const;
export const OPERATOR_DELEGATION_STATE_REVOKED = "revoked" as const;
export const OPERATOR_DELEGATION_STATE_HOLDER_MISMATCH = "holder_mismatch" as const;
export const OPERATOR_DELEGATION_STATE_OPERATOR_MISMATCH =
	"operator_mismatch" as const;

export type OperatorDelegationObservedState =
	| typeof OPERATOR_DELEGATION_STATE_PENDING
	| typeof OPERATOR_DELEGATION_STATE_ACTIVE
	| typeof OPERATOR_DELEGATION_STATE_EXPIRED
	| typeof OPERATOR_DELEGATION_STATE_REVOKED
	| typeof OPERATOR_DELEGATION_STATE_HOLDER_MISMATCH
	| typeof OPERATOR_DELEGATION_STATE_OPERATOR_MISMATCH;

export const operatorContainerDelegations = pgTable(
	"operator_container_delegation",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => nanoid()),
		customerUserId: text("customer_user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		applicationId: text("application_id")
			.notNull()
			.references(() => applications.applicationId, { onDelete: "cascade" }),
		nftTokenId: text("nft_token_id").notNull(),
		processorAddress: text("processor_address").notNull(),
		containerAddress: text("container_address").notNull(),
		operatorAddress: text("operator_address").notNull(),
		chainId: integer("chain_id").notNull(),
		siteRegistryAddress: text("site_registry_address").notNull(),
		holderAddress: text("holder_address").notNull(),
		grantTxHash: text("grant_tx_hash"),
		revokeTxHash: text("revoke_tx_hash"),
		expiresAt: timestamp("expires_at", { mode: "date" }),
		observedState: text("observed_state")
			.notNull()
			.default(OPERATOR_DELEGATION_STATE_PENDING),
		lastReconciledAt: timestamp("last_reconciled_at", { mode: "date" }),
		createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
		updatedAt: timestamp("updated_at", { mode: "date" }).notNull().defaultNow(),
	},
	(table) => [
		index("operator_container_delegation_customer_idx").on(table.customerUserId),
		index("operator_container_delegation_application_idx").on(table.applicationId),
		uniqueIndex("operator_container_delegation_app_container_uidx").on(
			table.applicationId,
			table.containerAddress,
		),
	],
);

export const operatorContainerDelegationsRelations = relations(
	operatorContainerDelegations,
	({ one }) => ({
		customer: one(user, {
			fields: [operatorContainerDelegations.customerUserId],
			references: [user.id],
		}),
		application: one(applications, {
			fields: [operatorContainerDelegations.applicationId],
			references: [applications.applicationId],
		}),
	}),
);