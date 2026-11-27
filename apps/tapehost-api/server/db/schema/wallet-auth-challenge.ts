import { index, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { user } from "./user";

export const walletAuthChallenge = pgTable(
	"wallet_auth_challenge",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => nanoid()),
		nonce: text("nonce").notNull(),
		walletAddress: text("wallet_address").notNull(),
		chainId: integer("chain_id").notNull(),
		domain: text("domain").notNull(),
		uri: text("uri").notNull(),
		expiresAt: timestamp("expires_at", { mode: "date" }).notNull(),
		consumedAt: timestamp("consumed_at", { mode: "date" }),
		createdAt: timestamp("created_at", { mode: "date" }).notNull().defaultNow(),
		requestIp: text("request_ip"),
		purpose: text("purpose").notNull().default("login"),
		linkUserId: text("link_user_id").references(() => user.id, {
			onDelete: "cascade",
		}),
	},
	(table) => [
		index("wallet_auth_challenge_nonce_idx").on(table.nonce),
		index("wallet_auth_challenge_expires_at_idx").on(table.expiresAt),
		index("wallet_auth_challenge_wallet_address_idx").on(table.walletAddress),
		index("wallet_auth_challenge_link_user_id_idx").on(table.linkUserId),
	],
);