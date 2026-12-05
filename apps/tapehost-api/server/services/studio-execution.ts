import { TRPCError } from "@trpc/server";
import { assertStudioProject } from "./studio-session";
import {
	createStudioExecution,
	getActiveStudioExecutionForChat,
	getStudioExecution,
	listExecutionEventsSince,
} from "./studio-execution-store";
import {
	kickStudioExecution,
	studioExecutionTickUrl,
} from "@/server/studio/lib/studio-execution-runner";
import type { StudioChatMessageRecord } from "@/server/db/schema/studio-chat";

const triggerRemoteRunner = async (executionId: string) => {
	const token = process.env.DEPLOYMENT_WORKER_TOKEN?.trim();
	const base =
		process.env.TAPEHOST_API_URL?.trim() ||
		process.env.VERCEL_URL?.trim() ||
		"http://127.0.0.1:3000";
	const url = studioExecutionTickUrl(
		base.startsWith("http") ? base : `https://${base}`,
		executionId,
	);
	if (!token) {
		console.log(`[studio-execution] ${executionId} no DEPLOYMENT_WORKER_TOKEN, running in-process`);
		kickStudioExecution(executionId);
		return;
	}
	void fetch(url, {
		method: "POST",
		headers: { authorization: `Bearer ${token}` },
	}).catch(() => kickStudioExecution(executionId));
};

export const startStudioExecution = async (input: {
	projectId: string;
	chatId: string;
	organizationId: string;
	userId: string;
	prompt: string;
	isEdit: boolean;
	assistantMessageId: string;
	userMessage: StudioChatMessageRecord;
}) => {
	await assertStudioProject(input.projectId, input.organizationId);
	const active = await getActiveStudioExecutionForChat(input.chatId);
	if (active) {
		console.log(`[studio-execution] resuming active ${active.id} (status=${active.status})`);
		return { executionId: active.id, resumed: true };
	}
	const row = await createStudioExecution(input);
	console.log(`[studio-execution] queued ${row.id} chat=${input.chatId}`);
	triggerRemoteRunner(row.id);
	return { executionId: row.id, resumed: false };
};

export const getStudioExecutionForOrg = async (
	executionId: string,
	organizationId: string,
) => {
	const row = await getStudioExecution(executionId);
	if (!row) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Execution not found" });
	}
	await assertStudioProject(row.projectId, organizationId);
	return row;
};

export const resumeStudioExecution = async (
	executionId: string,
	organizationId: string,
) => {
	const row = await getStudioExecutionForOrg(executionId, organizationId);
	if (row.status === "completed" || row.status === "failed") {
		return row;
	}
	triggerRemoteRunner(executionId);
	return row;
};

export { listExecutionEventsSince, getActiveStudioExecutionForChat };