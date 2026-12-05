import { eq } from "drizzle-orm";
import { db } from "@tapehost/server/db";
import { studioChat } from "@/server/db/schema/studio-chat";
import { studioSession } from "@/server/db/schema/studio-session";
import { getStudioExecution } from "./studio-execution-store";
import { createStudioChat, createStudioSession } from "./studio-session";
import { startStudioExecution } from "./studio-execution";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const resolveHeadlessScope = async (projectId?: string) => {
	const userId = process.env.STUDIO_HEADLESS_E2E_USER_ID?.trim();
	const organizationId = process.env.STUDIO_HEADLESS_E2E_ORG_ID?.trim();
	if (userId && organizationId) {
		return { ownerUserId: userId, organizationId, projectId };
	}
	if (projectId) {
		const [row] = await db
			.select({
				createdByUserId: studioSession.createdByUserId,
				organizationId: studioSession.organizationId,
			})
			.from(studioSession)
			.where(eq(studioSession.projectId, projectId))
			.limit(1);
		if (row) {
			return {
				ownerUserId: row.createdByUserId,
				organizationId: row.organizationId,
				projectId,
			};
		}
	}
	const [row] = await db
		.select({
			projectId: studioSession.projectId,
			createdByUserId: studioSession.createdByUserId,
			organizationId: studioSession.organizationId,
		})
		.from(studioSession)
		.limit(1);
	if (!row) {
		throw new Error(
			"No studio_session row found. Create a Studio project once, or set STUDIO_HEADLESS_E2E_USER_ID and STUDIO_HEADLESS_E2E_ORG_ID.",
		);
	}
	return {
		ownerUserId: row.createdByUserId,
		organizationId: row.organizationId,
		projectId: row.projectId,
	};
};

export const runHeadlessStudioE2e = async (input: {
	prompt: string;
	projectId?: string;
	chatId?: string;
	timeoutMs?: number;
}) => {
	const timeoutMs = input.timeoutMs ?? Number(process.env.STUDIO_E2E_TIMEOUT_MS ?? 900_000);
	const scope = await resolveHeadlessScope(input.projectId);

	let projectId = input.projectId?.trim() || scope.projectId || "";
	let chatId = input.chatId?.trim() || "";

	if (!projectId) {
		const created = await createStudioSession(scope, { name: "Headless E2E" });
		projectId = created.projectId;
		chatId = created.chatId;
	} else if (!chatId) {
		const createdChat = await createStudioChat(projectId, scope.organizationId, "Headless E2E");
		chatId = createdChat.id;
	}

	const assistantMessageId = `a-headless-${Date.now()}`;
	const userMessageId = `u-headless-${Date.now()}`;
	const { executionId } = await startStudioExecution({
		projectId,
		chatId,
		organizationId: scope.organizationId,
		userId: scope.ownerUserId,
		prompt: input.prompt,
		isEdit: false,
		assistantMessageId,
		userMessage: {
			id: userMessageId,
			role: "user",
			content: input.prompt,
		},
	});

	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		const row = await getStudioExecution(executionId);
		if (row?.status === "completed" || row?.status === "failed") {
			return {
				executionId,
				projectId,
				chatId,
				status: row.status,
				result: row.result,
				error: row.error,
			};
		}
		await sleep(2000);
	}

	throw new Error(`Headless E2E timed out after ${timeoutMs}ms (executionId=${executionId})`);
};