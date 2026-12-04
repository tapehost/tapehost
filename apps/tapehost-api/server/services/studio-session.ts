import { TRPCError } from "@trpc/server";
import { generateObject } from "ai";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@tapehost/server/db";
import { projects } from "@tapehost/server/db/schema";
import {
	assertUserCanAccessProject,
	createProject,
	findProjectById,
	type ProjectScope,
} from "@tapehost/server/services/project";
import {
	studioChat,
	type StudioChatMessageRecord,
} from "@/server/db/schema/studio-chat";
import { studioSession } from "@/server/db/schema/studio-session";
import { studioVercelSandbox } from "@/server/db/schema/studio-vercel-sandbox";
import { studioModel } from "@/server/studio/config";
import { createOpenRouter } from "@/server/studio/lib/openrouter";
import type { StudioActor } from "@/server/studio/studio-actor";
import { mergeChatMessages } from "./studio-chat-merge";
import { ensureProjectVercelSandbox } from "./studio-vercel-sandbox";

export const assertStudioProject = async (
	projectId: string,
	organizationId: string | null | undefined,
) => {
	const project = await findProjectById(projectId);
	if (!organizationId?.trim()) {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "Active organization required",
		});
	}
	assertUserCanAccessProject(project, organizationId);
	if (project.sourceType !== "studio") {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "Not a Studio project",
		});
	}
	const [row] = await db
		.select()
		.from(studioSession)
		.where(eq(studioSession.projectId, projectId))
		.limit(1);
	if (!row) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Studio session not found",
		});
	}
	return { project, session: row };
};

export const listStudioSessions = async (scope: ProjectScope) => {
	const rows = await db
		.select({
			projectId: studioSession.projectId,
			name: projects.name,
			createdAt: studioSession.createdAt,
			previewUrl: studioVercelSandbox.previewUrl,
			sandboxStatus: studioVercelSandbox.status,
		})
		.from(studioSession)
		.innerJoin(projects, eq(projects.projectId, studioSession.projectId))
		.leftJoin(
			studioVercelSandbox,
			eq(studioVercelSandbox.projectId, studioSession.projectId),
		)
		.where(
			and(
				eq(studioSession.organizationId, scope.organizationId),
				eq(studioSession.createdByUserId, scope.ownerUserId),
			),
		)
		.orderBy(desc(studioSession.createdAt));

	const projectIds = rows.map((r) => r.projectId);
	const chatRows = projectIds.length
		? await db
				.select({
					id: studioChat.id,
					projectId: studioChat.projectId,
					title: studioChat.title,
					updatedAt: studioChat.updatedAt,
				})
				.from(studioChat)
				.where(inArray(studioChat.projectId, projectIds))
				.orderBy(desc(studioChat.updatedAt))
		: [];

	const chatsByProject = new Map<
		string,
		Array<{ id: string; title: string; updatedAt: Date }>
	>();
	for (const chat of chatRows) {
		const list = chatsByProject.get(chat.projectId) ?? [];
		list.push({
			id: chat.id,
			title: chat.title,
			updatedAt: chat.updatedAt,
		});
		chatsByProject.set(chat.projectId, list);
	}

	return rows.map((row) => ({
		projectId: row.projectId,
		name: row.name,
		createdAt: row.createdAt,
		previewUrl:
			row.sandboxStatus === "running" ? row.previewUrl ?? null : null,
		chats: chatsByProject.get(row.projectId) ?? [],
	}));
};

export const createStudioSession = async (
	scope: ProjectScope,
	input: { name?: string },
) => {
	const name = input.name?.trim() || "Untitled site";
	const { project } = await createProject(
		{
			name,
			description: "Created in Tapehost Studio",
			sourceType: "studio",
			buildType: "static",
		},
		scope,
	);

	await db.insert(studioSession).values({
		projectId: project.projectId,
		organizationId: scope.organizationId,
		createdByUserId: scope.ownerUserId,
	});

	const [initialChat] = await db
		.insert(studioChat)
		.values({
			projectId: project.projectId,
			title: name,
			messages: [],
		})
		.returning({ id: studioChat.id, title: studioChat.title });

	const actor: StudioActor = {
		userId: scope.ownerUserId,
		organizationId: scope.organizationId,
		projectId: project.projectId,
	};

	let sandbox: Awaited<ReturnType<typeof ensureProjectVercelSandbox>> | null =
		null;
	try {
		sandbox = await ensureProjectVercelSandbox(actor);
	} catch (error) {
		console.warn(
			"[studio] initial sandbox provisioning failed (user can retry ensureSandbox)",
			error,
		);
	}

	return {
		projectId: project.projectId,
		chatId: initialChat!.id,
		name: project.name,
		previewUrl: sandbox?.url ?? null,
		sandboxId: sandbox?.sandboxId ?? null,
	};
};

export const getStudioSession = async (
	projectId: string,
	organizationId: string | null | undefined,
) => {
	const { project } = await assertStudioProject(projectId, organizationId);
	const sandbox = await getStudioSandboxRowOptional(projectId);
	const chats = await db
		.select({
			id: studioChat.id,
			title: studioChat.title,
			updatedAt: studioChat.updatedAt,
		})
		.from(studioChat)
		.where(eq(studioChat.projectId, projectId))
		.orderBy(desc(studioChat.updatedAt));

	return {
		projectId: project.projectId,
		name: project.name,
		previewUrl:
			sandbox?.status === "running" ? sandbox.previewUrl : null,
		sandboxId:
			sandbox?.status === "running" ? sandbox.vercelSandboxId : null,
		chats,
	};
};

export const createStudioChat = async (
	projectId: string,
	organizationId: string | null | undefined,
	title?: string,
) => {
	await assertStudioProject(projectId, organizationId);
	const [created] = await db
		.insert(studioChat)
		.values({
			projectId,
			title: title?.trim() || "New chat",
			messages: [],
		})
		.returning({
			id: studioChat.id,
			projectId: studioChat.projectId,
			title: studioChat.title,
			updatedAt: studioChat.updatedAt,
		});
	return created!;
};

export const getStudioChat = async (
	chatId: string,
	organizationId: string | null | undefined,
) => {
	const [chat] = await db
		.select({
			id: studioChat.id,
			projectId: studioChat.projectId,
			title: studioChat.title,
			messages: studioChat.messages,
			updatedAt: studioChat.updatedAt,
		})
		.from(studioChat)
		.where(eq(studioChat.id, chatId))
		.limit(1);
	if (!chat) {
		throw new TRPCError({ code: "NOT_FOUND", message: "Chat not found" });
	}
	await assertStudioProject(chat.projectId, organizationId);
	return chat;
};

export const appendStudioChatMessages = async (
	chatId: string,
	organizationId: string | null | undefined,
	incoming: StudioChatMessageRecord[],
	title?: string,
) => {
	await getStudioChat(chatId, organizationId);
	// Row lock: the server (generation complete) and the client (build outcome) both write this chat.
	return db.transaction(async (tx) => {
		const [chat] = await tx
			.select({ title: studioChat.title, messages: studioChat.messages })
			.from(studioChat)
			.where(eq(studioChat.id, chatId))
			.for("update");
		const nextMessages = mergeChatMessages(chat!.messages, incoming);
		const nextTitle =
			title?.trim() && chat!.title === "New chat" ? title.trim() : chat!.title;
		await tx
			.update(studioChat)
			.set({
				messages: nextMessages,
				title: nextTitle,
				updatedAt: new Date(),
			})
			.where(eq(studioChat.id, chatId));
		return { id: chatId, title: nextTitle, messages: nextMessages };
	});
};

const autoNameSchema = z.object({
	projectName: z
		.string()
		.min(1)
		.max(48)
		.describe("Short 2-4 word brand or site name in Title Case"),
	chatTitle: z
		.string()
		.min(1)
		.max(64)
		.describe("Concise 3-6 word summary of what the user asked for"),
});

export const autoNameStudio = async (input: {
	projectId: string;
	chatId: string;
	organizationId: string | null | undefined;
	prompt: string;
	renameProject: boolean;
}) => {
	await assertStudioProject(input.projectId, input.organizationId);
	const fallback =
		input.prompt.trim().slice(0, 48).replace(/\s+/g, " ") || "Untitled site";

	let projectName = fallback;
	let chatTitle = fallback;

	try {
		const { object } = await generateObject({
			model: createOpenRouter()(studioModel),
			schema: autoNameSchema,
			prompt: `Generate a concise project name and chat title for this web app request.\n\nUser request: "${input.prompt.slice(0, 400)}"`,
		});
		if (object.projectName.trim()) projectName = object.projectName.trim();
		if (object.chatTitle.trim()) chatTitle = object.chatTitle.trim();
	} catch (error) {
		console.warn("[studio] autoName fallback:", error);
	}

	if (input.renameProject) {
		await db
			.update(projects)
			.set({ name: projectName })
			.where(eq(projects.projectId, input.projectId));
	}

	await db
		.update(studioChat)
		.set({ title: chatTitle, updatedAt: new Date() })
		.where(
			and(
				eq(studioChat.id, input.chatId),
				eq(studioChat.projectId, input.projectId),
			),
		);

	return { projectName, chatTitle };
};

const getStudioSandboxRowOptional = async (projectId: string) => {
	const [row] = await db
		.select()
		.from(studioVercelSandbox)
		.where(eq(studioVercelSandbox.projectId, projectId))
		.limit(1);
	return row ?? null;
};
