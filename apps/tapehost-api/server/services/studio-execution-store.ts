import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db } from "@tapehost/server/db";
import {
	type StudioExecutionCheckpoint,
	type StudioExecutionResult,
	studioExecution,
	studioExecutionEvent,
} from "@/server/db/schema/studio-execution";
import type { StudioChatMessageRecord } from "@/server/db/schema/studio-chat";
import { appendStudioChatMessages } from "./studio-session";

export type StudioExecutionRow = typeof studioExecution.$inferSelect;

export const createStudioExecution = async (input: {
	projectId: string;
	chatId: string;
	organizationId: string;
	userId: string;
	prompt: string;
	isEdit: boolean;
	assistantMessageId: string;
	userMessage: StudioChatMessageRecord;
}) => {
	return db.transaction(async (tx) => {
		const [row] = await tx
			.insert(studioExecution)
			.values({
				projectId: input.projectId,
				chatId: input.chatId,
				organizationId: input.organizationId,
				userId: input.userId,
				prompt: input.prompt,
				isEdit: input.isEdit,
				assistantMessageId: input.assistantMessageId,
				status: "queued",
				phase: "queued",
				checkpoint: { step: "sandbox" },
			})
			.returning();
		await tx
			.update(studioExecution)
			.set({ updatedAt: new Date() })
			.where(eq(studioExecution.id, row!.id));
		await appendStudioChatMessages(
			input.chatId,
			input.organizationId,
			[input.userMessage],
		);
		return row!;
	});
};

let eventSeqCounters = new Map<string, number>();

export const appendExecutionEvent = async (
	executionId: string,
	type: string,
	payload: Record<string, unknown> = {},
) => {
	const nextSeq =
		(eventSeqCounters.get(executionId) ??
			(
				await db
					.select({ max: sql<number>`coalesce(max(${studioExecutionEvent.seq}), 0)` })
					.from(studioExecutionEvent)
					.where(eq(studioExecutionEvent.executionId, executionId))
			)[0]?.max ??
			0) + 1;
	eventSeqCounters.set(executionId, nextSeq);

	const [event] = await db
		.insert(studioExecutionEvent)
		.values({
			executionId,
			seq: nextSeq,
			type,
			payload,
		})
		.returning();
	await db
		.update(studioExecution)
		.set({ updatedAt: new Date() })
		.where(eq(studioExecution.id, executionId));
	return event!;
};

export const updateStudioExecution = async (
	executionId: string,
	patch: {
		status?: string;
		phase?: string;
		checkpoint?: StudioExecutionCheckpoint;
		result?: StudioExecutionResult;
		error?: string | null;
		startedAt?: Date;
		completedAt?: Date;
	},
) => {
	const [row] = await db
		.update(studioExecution)
		.set({ ...patch, updatedAt: new Date() })
		.where(eq(studioExecution.id, executionId))
		.returning();
	return row ?? null;
};

export const getStudioExecution = async (executionId: string) => {
	const [row] = await db
		.select()
		.from(studioExecution)
		.where(eq(studioExecution.id, executionId))
		.limit(1);
	return row ?? null;
};

export const getActiveStudioExecutionForChat = async (chatId: string) => {
	const [row] = await db
		.select()
		.from(studioExecution)
		.where(
			and(
				eq(studioExecution.chatId, chatId),
				inArray(studioExecution.status, ["queued", "running"]),
			),
		)
		.orderBy(desc(studioExecution.createdAt))
		.limit(1);
	return row ?? null;
};

export const listExecutionEventsSince = async (
	executionId: string,
	afterSeq: number,
) => {
	return db
		.select()
		.from(studioExecutionEvent)
		.where(
			and(
				eq(studioExecutionEvent.executionId, executionId),
				gt(studioExecutionEvent.seq, afterSeq),
			),
		)
		.orderBy(studioExecutionEvent.seq);
};

export const claimStudioExecution = async (executionId: string) => {
	const [row] = await db
		.update(studioExecution)
		.set({
			status: "running",
			startedAt: sql`coalesce(${studioExecution.startedAt}, now())`,
			updatedAt: new Date(),
		})
		.where(
			and(
				eq(studioExecution.id, executionId),
				inArray(studioExecution.status, ["queued", "running"]),
			),
		)
		.returning();
	return row ?? null;
};

export const clearExecutionEventCache = (executionId: string) => {
	eventSeqCounters.delete(executionId);
};