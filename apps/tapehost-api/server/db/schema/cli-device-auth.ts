import { pgEnum, pgTable, text } from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";

export const cliDeviceStatus = pgEnum("cliDeviceStatus", [
	"pending",
	"completed",
	"expired",
]);

export const cliDeviceAuth = pgTable("cli_device_auth", {
	id: text("id")
		.primaryKey()
		.$defaultFn(() => nanoid()),
	codeHash: text("codeHash").notNull().unique(),
	status: cliDeviceStatus("status").notNull().default("pending"),
	userId: text("userId"),
	organizationId: text("organizationId"),
	apiKey: text("apiKey"),
	expiresAt: text("expiresAt").notNull(),
	consumedAt: text("consumedAt"),
	createdAt: text("createdAt")
		.notNull()
		.$defaultFn(() => new Date().toISOString()),
});