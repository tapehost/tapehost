import { relations } from "drizzle-orm";
import { boolean, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { studioChat } from "./studio-chat";
import { studioSession } from "./studio-session";

export type StudioExecutionCheckpoint = {
	step: "sandbox" | "generate" | "apply" | "verify" | "done";
	generatedCode?: string;
	conversational?: string;
	applyCompleted?: boolean;
	verificationRound?: number;
};

export type StudioExecutionResult = {
	buildPassed?: boolean;
	previewOk?: boolean;
	appliedFiles?: string[];
	verified?: boolean;
};

export const studioExecution = pgTable("studio_execution", {
	id: text("id")
		.primaryKey()
		.$defaultFn(() => nanoid()),
	projectId: text("project_id")
		.notNull()
		.references(() => studioSession.projectId, { onDelete: "cascade" }),
	chatId: text("chat_id")
		.notNull()
		.references(() => studioChat.id, { onDelete: "cascade" }),
	organizationId: text("organization_id").notNull(),
	userId: text("user_id").notNull(),
	status: text("status").notNull().default("queued"),
	phase: text("phase").notNull().default("queued"),
	prompt: text("prompt").notNull(),
	isEdit: boolean("is_edit").notNull().default(false),
	assistantMessageId: text("assistant_message_id").notNull(),
	checkpoint: jsonb("checkpoint")
		.$type<StudioExecutionCheckpoint>()
		.notNull()
		.default({ step: "sandbox" }),
	result: jsonb("result")
		.$type<StudioExecutionResult>()
		.notNull()
		.default({}),
	error: text("error"),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	startedAt: timestamp("started_at", { withTimezone: true }),
	completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const studioExecutionEvent = pgTable("studio_execution_event", {
	id: text("id")
		.primaryKey()
		.$defaultFn(() => nanoid()),
	executionId: text("execution_id")
		.notNull()
		.references(() => studioExecution.id, { onDelete: "cascade" }),
	seq: integer("seq").notNull(),
	type: text("type").notNull(),
	payload: jsonb("payload").notNull().default({}),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const studioExecutionRelations = relations(studioExecution, ({ one, many }) => ({
	chat: one(studioChat, {
		fields: [studioExecution.chatId],
		references: [studioChat.id],
	}),
	events: many(studioExecutionEvent),
}));

export const studioExecutionEventRelations = relations(
	studioExecutionEvent,
	({ one }) => ({
		execution: one(studioExecution, {
			fields: [studioExecutionEvent.executionId],
			references: [studioExecution.id],
		}),
	}),
);