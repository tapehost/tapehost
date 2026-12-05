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
	const [row] = await db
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
	// Not inside a transaction with the insert: the insert holds a FOR KEY SHARE lock on the chat row (FK),
	// and appendStudioChatMessages takes FOR UPDATE on it from another connection, which deadlocks.
	await appendStudioChatMessages(input.chatId, input.organizationId, [
		input.userMessage,
	]);
	return row!;
};

let eventSeqCounters = new Map<string, number>();
const pendingEventQueues = new Map<
	string,
	Array<{ type: string; payload: Record<string, unknown> }>
>();
const activeEventFlushes = new Map<string, Promise<void>>();

const flushEventQueue = async (executionId: string): Promise<void> => {
	while (true) {
		const batch = pendingEventQueues.get(executionId);
		if (!batch || batch.length === 0) {
			pendingEventQueues.delete(executionId);
			return;
		}
		pendingEventQueues.set(executionId, []);

		let baseSeq = eventSeqCounters.get(executionId);
		if (baseSeq === undefined) {
			const [row] = await db
				.select({
					max: sql<number>`coalesce(max(${studioExecutionEvent.seq}), 0)`,
				})
				.from(studioExecutionEvent)
				.where(eq(studioExecutionEvent.executionId, executionId));
			baseSeq = row?.max ?? 0;
		}

		const rows = batch.map((item, idx) => ({
			executionId,
			seq: baseSeq + idx + 1,
			type: item.type,
			payload: item.payload,
		}));
		eventSeqCounters.set(executionId, baseSeq + rows.length);

		await db.insert(studioExecutionEvent).values(rows);
		await db
			.update(studioExecution)
			.set({ updatedAt: new Date() })
			.where(eq(studioExecution.id, executionId));
	}
};

/** Buffers an execution event and flushes in bulk asynchronously so streaming is never blocked on DB roundtrips. */
export const queueExecutionEvent = (
	executionId: string,
	type: string,
	payload: Record<string, unknown> = {},
) => {
	const queue = pendingEventQueues.get(executionId) ?? [];
	queue.push({ type, payload });
	pendingEventQueues.set(executionId, queue);

	if (!activeEventFlushes.has(executionId)) {
		const promise = flushEventQueue(executionId)
			.catch((error) => {
				console.error("[studio-execution] event flush failed", executionId, error);
			})
			.finally(() => {
				activeEventFlushes.delete(executionId);
				if ((pendingEventQueues.get(executionId)?.length ?? 0) > 0) {
					void flushExecutionEvents(executionId);
				}
			});
		activeEventFlushes.set(executionId, promise);
	}
};

export const flushExecutionEvents = async (executionId: string): Promise<void> => {
	const active = activeEventFlushes.get(executionId);
	if (active) {
		await active;
		return;
	}
	if ((pendingEventQueues.get(executionId)?.length ?? 0) > 0) {
		const promise = flushEventQueue(executionId)
			.catch((error) => {
				console.error("[studio-execution] event flush failed", executionId, error);
			})
			.finally(() => {
				activeEventFlushes.delete(executionId);
			});
		activeEventFlushes.set(executionId, promise);
		await promise;
	}
};

export const appendExecutionEvent = async (
	executionId: string,
	type: string,
	payload: Record<string, unknown> = {},
) => {
	queueExecutionEvent(executionId, type, payload);
	await flushExecutionEvents(executionId);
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
	pendingEventQueues.delete(executionId);
};