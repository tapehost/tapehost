import { useCallback } from "react";
import { useRouter } from "next/router";
import { differenceInSeconds } from "date-fns";
import { toast } from "sonner";
import { StudioAiShell } from "@/components/studio/studio-ai-shell";
import { useStaticDeployWithGasPreflight } from "@/components/dashboard/application/deployments/use-static-deploy-with-gas-preflight";
import type { StudioChatLine } from "@/lib/use-studio-codegen";
import { api } from "@/utils/api";

type Props = {
	appName: string;
};

export function StudioBuilderWorkspace({ appName }: Props) {
	const router = useRouter();
	const projectIdFromQuery =
		typeof router.query.project === "string" ? router.query.project : null;
	const chatIdFromQuery =
		typeof router.query.chat === "string" ? router.query.chat : null;

	const { data: sessions, refetch: refetchSessions } =
		api.studio.list.useQuery();
	const { data: activeSession, refetch: refetchActiveSession } =
		api.studio.get.useQuery(
			{ projectId: projectIdFromQuery ?? "" },
			{ enabled: Boolean(projectIdFromQuery) },
		);
	const resolvedChatId =
		chatIdFromQuery ?? activeSession?.chats?.[0]?.id ?? null;
	const { data: activeExecution } = api.studio.getActiveExecution.useQuery(
		{ chatId: resolvedChatId ?? "" },
		{ enabled: Boolean(resolvedChatId), refetchInterval: 5000 },
	);
	const { data: activeChat, refetch: refetchChat } = api.studio.getChat.useQuery(
		{ chatId: resolvedChatId ?? "" },
		{
			enabled: Boolean(resolvedChatId),
			// The prompt is saved first and the server saves the reply when generation ends, even if
			// this tab was closed or reloaded meanwhile. Poll until the reply lands (give up after 5 min).
			refetchInterval: (query) => {
				const chat = query.state.data;
				const waitingForReply =
					chat?.messages.at(-1)?.role === "user" &&
					differenceInSeconds(new Date(), new Date(chat.updatedAt)) < 90;
				return activeExecution || waitingForReply ? 3000 : false;
			},
		},
	);

	const createSession = api.studio.create.useMutation();
	const createChat = api.studio.createChat.useMutation();
	const appendMessages = api.studio.appendMessages.useMutation();
	const autoName = api.studio.autoName.useMutation();
	const ensureSandbox = api.studio.ensureSandbox.useMutation();
	const startExecution = api.studio.startExecution.useMutation();
	const publish = api.studio.publish.useMutation();

	// Publishing goes through the shared gas preflight so a low balance opens the funding modal
	// instead of surfacing a backend error.
	const {
		runPreflightAndMaybeDeploy,
		modal: publishGasModal,
		isPreflighting,
		isDeploying,
	} = useStaticDeployWithGasPreflight({
		projectId: projectIdFromQuery ?? undefined,
		enabled: true,
		runDeploy: (input) =>
			publish.mutateAsync({ ...input, projectId: projectIdFromQuery! }),
		onSuccess: async () => {
			toast.success("Publish queued");
			await router.push(`/project/${projectIdFromQuery}?tab=deployments`);
		},
	});

	const onCreateProject = useCallback(
		async (name: string) => {
			const created = await createSession.mutateAsync({ name });
			void refetchSessions();
			return { projectId: created.projectId, chatId: created.chatId };
		},
		[createSession, refetchSessions],
	);

	const onCreateChat = useCallback(
		async (projectId: string, title?: string) => {
			const created = await createChat.mutateAsync({ projectId, title });
			void refetchSessions();
			return { id: created.id };
		},
		[createChat, refetchSessions],
	);

	const onAppendMessages = useCallback(
		async (chatId: string, messages: StudioChatLine[], title?: string) => {
			await appendMessages.mutateAsync({ chatId, messages, title });
			void refetchSessions();
		},
		[appendMessages, refetchSessions],
	);

	const onAutoName = useCallback(
		async (input: {
			projectId: string;
			chatId: string;
			prompt: string;
			renameProject: boolean;
		}) => {
			const res = await autoName.mutateAsync(input);
			await Promise.all([refetchSessions(), refetchActiveSession()]);
			return res;
		},
		[autoName, refetchActiveSession, refetchSessions],
	);

	const onEnsureSandbox = useCallback(
		(projectId: string) => ensureSandbox.mutateAsync({ projectId }),
		[ensureSandbox],
	);

	const onPublish = useCallback(async () => {
		if (!projectIdFromQuery) {
			toast.error("Start a build first");
			return;
		}
		await runPreflightAndMaybeDeploy({ title: "Studio publish" });
	}, [projectIdFromQuery, runPreflightAndMaybeDeploy]);

	const onExecutionComplete = useCallback(() => {
		void refetchChat();
		void refetchActiveSession();
		void refetchSessions();
	}, [refetchActiveSession, refetchChat, refetchSessions]);

	return (
		<>
			{publishGasModal}
			<StudioAiShell
			appName={appName}
			sessions={sessions ?? []}
			activeProjectId={projectIdFromQuery}
			activeChatId={resolvedChatId}
			activeChatMessages={
				resolvedChatId ? (activeChat?.messages ?? null) : []
			}
			activePreviewUrl={activeSession?.previewUrl ?? null}
			onCreateProject={onCreateProject}
			onCreateChat={onCreateChat}
			onAppendMessages={onAppendMessages}
			onAutoName={onAutoName}
			onEnsureSandbox={onEnsureSandbox}
			onStartExecution={(input) => startExecution.mutateAsync(input)}
			activeExecutionId={activeExecution?.id ?? null}
			onExecutionComplete={onExecutionComplete}
			onPublish={onPublish}
			publishing={publish.isPending || isPreflighting || isDeploying}
		/>
		</>
	);
}
