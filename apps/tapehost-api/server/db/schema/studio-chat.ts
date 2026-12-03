import { relations } from "drizzle-orm";
import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { studioSession } from "./studio-session";

export type StudioChatMessageRecord = {
	id: string;
	role: "user" | "ai" | "system" | "error";
	content: string;
	files?: string[];
};

export const studioChat = pgTable("studio_chat", {
	id: text("id")
		.primaryKey()
		.$defaultFn(() => nanoid()),
	projectId: text("project_id")
		.notNull()
		.references(() => studioSession.projectId, { onDelete: "cascade" }),
	title: text("title").notNull().default("New chat"),
	messages: jsonb("messages")
		.$type<StudioChatMessageRecord[]>()
		.notNull()
		.default([]),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const studioChatRelations = relations(studioChat, ({ one }) => ({
	session: one(studioSession, {
		fields: [studioChat.projectId],
		references: [studioSession.projectId],
	}),
}));
