"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import { differenceInSeconds } from "date-fns";
import { toast } from "sonner";
import {
	CheckCircle2,
	Code2,
	FileCode2,
	FolderOpen,
	Loader2,
	UploadCloud,
	XCircle,
} from "lucide-react";
import MatrixOrb from "@/components/ui/matrix-orb";
import { PromptBox } from "@/components/ui/prompt-box";
import { AiStatus, type AiStatusState } from "@/components/ui/ai-status";
import { StreamingResponse } from "@/components/ui/streaming-response";
import { Button } from "@/components/ui/button";
import { StudioChatMessage } from "@/components/studio/studio-chat-message";
import {
	type StudioChatLine,
	useStudioCodegen,
} from "@/lib/use-studio-codegen";
import { cn } from "@/lib/utils";

type ChatSummary = {
	id: string;
	title: string;
	updatedAt: string | Date;
};

type SessionRow = {
	projectId: string;
	name: string;
	previewUrl: string | null;
	chats: ChatSummary[];
};

type Props = {
	sessions: SessionRow[];
	activeProjectId: string | null;
	activeChatId: string | null;
	activeChatMessages: StudioChatLine[] | null;
	activePreviewUrl: string | null;
	onCreateProject: (
		name: string,
	) => Promise<{ projectId: string; chatId: string }>;
	onCreateChat: (
		projectId: string,
		title?: string,
	) => Promise<{ id: string }>;
	onAppendMessages: (
		chatId: string,
		messages: StudioChatLine[],
		title?: string,
	) => Promise<void>;
	onAutoName: (input: {
		projectId: string;
		chatId: string;
		prompt: string;
		renameProject: boolean;
	}) => Promise<unknown>;
	onEnsureSandbox: (
		projectId: string,
	) => Promise<{ url: string; created?: boolean; restored?: boolean }>;
	onStartExecution: (input: {
		projectId: string;
		chatId: string;
		prompt: string;
		isEdit: boolean;
		assistantMessageId: string;
		userMessage: StudioChatLine;
	}) => Promise<{ executionId: string; resumed?: boolean }>;
	activeExecutionId?: string | null;
	onExecutionComplete?: () => void;
	onPublish: () => Promise<void>;
	publishing?: boolean;
	appName: string;
};

/** Icon for a phase that is actively doing work; null when nothing is running. */
const phaseToAiStatus = (phase: string): AiStatusState | null => {
	if (
		phase === "sandbox" ||
		phase === "creating" ||
		phase === "building" ||
		phase === "verifying"
	) {
		return "analyzing";
	}
	if (phase === "generating" || phase === "applying") return "writing";
	return null;
};

export function StudioAiShell({
	sessions,
	activeProjectId,
	activeChatId,
	activeChatMessages,
	activePreviewUrl,
	onCreateProject,
	onCreateChat,
	onAppendMessages,
	onAutoName,
	onEnsureSandbox,
	onStartExecution,
	activeExecutionId = null,
	onExecutionComplete,
	onPublish,
	publishing = false,
}: Props) {
	const router = useRouter();
	const [prompt, setPrompt] = useState("");
	const [localProjectId, setLocalProjectId] = useState<string | null>(
		activeProjectId,
	);
	const [localChatId, setLocalChatId] = useState<string | null>(activeChatId);
	const [bootstrapping, setBootstrapping] = useState(false);
	const [restartingSandbox, setRestartingSandbox] = useState(false);
	const [streamBlurring, setStreamBlurring] = useState(false);
	// Below lg the chat and preview can't sit side by side, so one is shown at a time.
	const [mobileTab, setMobileTab] = useState<"chat" | "preview">("chat");
	const iframeRef = useRef<HTMLIFrameElement>(null);
	const chatScrollRef = useRef<HTMLDivElement>(null);
	const rawStreamRef = useRef<HTMLPreElement>(null);
	const loadedChatKeyRef = useRef<string | null>(null);
	const restoredProjectRef = useRef<string | null>(null);
	const attachedExecutionRef = useRef<string | null>(null);

	const projectId = localProjectId ?? activeProjectId;
	const chatId = localChatId ?? activeChatId;
	const hasThread = Boolean(projectId);

	const {
		phase,
		statusLine,
		streamText,
		rawStream,
		streamedFiles,
		streaming,
		previewUrl,
		setPreviewUrl,
		messages,
		toolCalls,
		beginPrompt,
		failPrompt,
		resetThread,
		restoreSandbox,
		runPrompt,
		attachToExecution,
	} = useStudioCodegen(onEnsureSandbox, onStartExecution, onExecutionComplete);

	useEffect(() => {
		setLocalProjectId(activeProjectId);
	}, [activeProjectId]);

	useEffect(() => {
		setLocalChatId(activeChatId);
	}, [activeChatId]);

	useEffect(() => {
		if (!activeProjectId) {
			if (!bootstrapping && loadedChatKeyRef.current !== null) {
				loadedChatKeyRef.current = null;
				resetThread([], false);
				setPreviewUrl(null);
			}
			return;
		}
		if (bootstrapping || (activeChatId && activeChatMessages === null)) return;
		const key = `${activeProjectId}:${activeChatId ?? ""}`;
		if (loadedChatKeyRef.current === key) return;
		loadedChatKeyRef.current = key;
		const initial = activeChatMessages ?? [];
		// Never wipe messages already in the current thread if DB hasn't caught up yet.
		if (initial.length === 0 && messages.length > 0 && localProjectId === activeProjectId) {
			return;
		}
		resetThread(initial, Boolean(activePreviewUrl) || initial.length > 0);
	}, [
		activeProjectId,
		activeChatId,
		activeChatMessages,
		activePreviewUrl,
		bootstrapping,
		localProjectId,
		messages.length,
		resetThread,
		setPreviewUrl,
	]);

	const effectivePreview = previewUrl ?? activePreviewUrl;
	const activity = phaseToAiStatus(phase);
	const busy =
		bootstrapping ||
		phase === "creating" ||
		phase === "sandbox" ||
		phase === "applying" ||
		phase === "building" ||
		phase === "verifying" ||
		streaming;

	useEffect(() => {
		if (!activeExecutionId || !projectId || busy) return;
		if (attachedExecutionRef.current === activeExecutionId) return;
		attachedExecutionRef.current = activeExecutionId;
		void attachToExecution(activeExecutionId, projectId).finally(() => {
			if (attachedExecutionRef.current === activeExecutionId) {
				attachedExecutionRef.current = null;
			}
		});
	}, [activeExecutionId, attachToExecution, busy, projectId]);

	useEffect(() => {
		if (busy || !activeProjectId || !activeChatId || !activeChatMessages?.length)
			return;
		if (restoredProjectRef.current === activeProjectId) return;
		restoredProjectRef.current = activeProjectId;
		void restoreSandbox(activeProjectId);
	}, [activeProjectId, activeChatId, activeChatMessages, busy, restoreSandbox]);

	// Keepalive: while Studio is open, confirm the sandbox is alive; if it stopped/recreated,
	// immediately show the loading preview until the new sandbox URL is ready.
	const ensuringSandboxRef = useRef(false);
	const ensureLiveSandbox = useCallback(
		(pid: string) => {
			if (ensuringSandboxRef.current) return;
			ensuringSandboxRef.current = true;
			onEnsureSandbox(pid)
				.then((sandbox) => {
					if (sandbox.created || sandbox.restored) {
						setRestartingSandbox(true);
						setPreviewUrl(sandbox.url);
						setTimeout(() => setRestartingSandbox(false), 1500);
					} else {
						setPreviewUrl(sandbox.url);
					}
				})
				.catch((error) =>
					console.error("[studio] sandbox keepalive failed", error),
				)
				.finally(() => {
					ensuringSandboxRef.current = false;
				});
		},
		[onEnsureSandbox, setPreviewUrl],
	);

	useEffect(() => {
		if (!projectId || busy || activeExecutionId) return;
		const timer = setInterval(() => {
			if (!document.hidden) ensureLiveSandbox(projectId);
		}, 20_000);
		const onVisible = () => {
			if (!document.hidden) ensureLiveSandbox(projectId);
		};
		window.addEventListener("focus", onVisible);
		document.addEventListener("visibilitychange", onVisible);
		return () => {
			clearInterval(timer);
			window.removeEventListener("focus", onVisible);
			document.removeEventListener("visibilitychange", onVisible);
		};
	}, [projectId, busy, activeExecutionId, ensureLiveSandbox]);

	useEffect(() => {
		if (activePreviewUrl) setPreviewUrl(activePreviewUrl);
	}, [activePreviewUrl, setPreviewUrl]);

	useEffect(() => {
		const el = chatScrollRef.current;
		if (el) el.scrollTop = el.scrollHeight;
	}, [messages.length, streamText, rawStream, statusLine]);

	// Paced code-stream scroll: brief pause + subtle blur, smooth scroll down, then sharpen back into focus.
	useEffect(() => {
		const el = rawStreamRef.current;
		if (!el || !rawStream) return;
		let settleTimer: ReturnType<typeof setTimeout> | undefined;
		const pauseTimer = setTimeout(() => {
			setStreamBlurring(true);
			el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
			settleTimer = setTimeout(() => setStreamBlurring(false), 280);
		}, 140);
		return () => {
			clearTimeout(pauseTimer);
			if (settleTimer) clearTimeout(settleTimer);
		};
	}, [rawStream]);

	const activeSessionRow = useMemo(
		() => sessions.find((s) => s.projectId === projectId) ?? null,
		[projectId, sessions],
	);

	const activeChatSummary = useMemo(
		() => activeSessionRow?.chats.find((c) => c.id === chatId) ?? null,
		[activeSessionRow, chatId],
	);

	// The prompt is saved before its reply. If a reload finds a prompt with no reply yet, show how long
	// it has been waiting. After 90s nothing is coming, so say so and let the user send it again.
	const awaitingSeconds =
		!busy &&
		!activeExecutionId &&
		phase !== "done" &&
		phase !== "error" &&
		messages.at(-1)?.role === "user" &&
		activeChatSummary
			? differenceInSeconds(new Date(), new Date(activeChatSummary.updatedAt))
			: null;
	const awaitingReply = awaitingSeconds !== null && awaitingSeconds < 90;
	const replyNotSaved = awaitingSeconds !== null && awaitingSeconds >= 90;
	const loadingChat = Boolean(
		activeProjectId &&
			activeChatId &&
			activeChatMessages === null &&
			loadedChatKeyRef.current !== `${activeProjectId}:${activeChatId}`,
	);

	useEffect(() => {
		if (busy || !activeChatMessages) return;
		if (loadedChatKeyRef.current !== `${activeProjectId}:${activeChatId ?? ""}`) {
			return;
		}
		if (activeChatMessages.length > messages.length) {
			resetThread(activeChatMessages, true);
		}
	}, [
		activeChatId,
		activeChatMessages,
		activeProjectId,
		busy,
		messages.length,
		resetThread,
	]);

	const refreshPreview = useCallback(() => {
		if (!iframeRef.current || !effectivePreview) return;
		const sep = effectivePreview.includes("?") ? "&" : "?";
		iframeRef.current.src = `${effectivePreview}${sep}t=${Date.now()}`;
	}, [effectivePreview]);

	useEffect(() => {
		if (phase === "done") refreshPreview();
	}, [phase, refreshPreview]);

	const handleSubmit = useCallback(
		async (text: string) => {
			const trimmed = text.trim();
			if (!trimmed || busy) return;
			setPrompt("");
			setBootstrapping(true);
			// Transition into the chat view immediately and show the exact step while project/chat setup runs.
			const initialStep = !projectId
				? "Creating project…"
				: !chatId
					? "Creating chat…"
					: "Saving message…";
			const userMsg = beginPrompt(trimmed, initialStep);
			try {
				let pid = projectId;
				let cid = chatId;
				let shouldNameProject = false;
				let shouldNameChat = false;

				if (!pid) {
					const created = await onCreateProject("New site");
					pid = created.projectId;
					cid = created.chatId;
					shouldNameProject = true;
					shouldNameChat = true;
					loadedChatKeyRef.current = `${pid}:${cid}`;
					restoredProjectRef.current = pid;
					setLocalProjectId(pid);
					setLocalChatId(cid);
					void router.push(
						{ pathname: "/studio", query: { project: pid, chat: cid } },
						undefined,
						{ shallow: true },
					);
				} else if (!cid) {
					const createdChat = await onCreateChat(pid, "New chat");
					cid = createdChat.id;
					shouldNameChat = true;
					loadedChatKeyRef.current = `${pid}:${cid}`;
					setLocalChatId(cid);
					void router.push(
						{ pathname: "/studio", query: { project: pid, chat: cid } },
						undefined,
						{ shallow: true },
					);
				} else if (
					activeChatSummary?.title === "New chat" ||
					messages.length === 0
				) {
					shouldNameChat = true;
				}

				const targetProjectId = pid;
				const targetChatId = cid;

				if (shouldNameChat && targetChatId) {
					void onAutoName({
						projectId: targetProjectId,
						chatId: targetChatId,
						prompt: trimmed,
						renameProject: shouldNameProject,
					}).catch(() => {});
				}

				await runPrompt(
					trimmed,
					targetProjectId,
					targetChatId,
					async (newLines) => {
						if (targetChatId) {
							await onAppendMessages(targetChatId, newLines);
						}
					},
					userMsg,
				);
			} catch (err) {
				failPrompt(err);
				toast.error(err instanceof Error ? err.message : "Could not start");
			} finally {
				setBootstrapping(false);
			}
		},
		[
			activeChatSummary?.title,
			beginPrompt,
			busy,
			chatId,
			failPrompt,
			messages.length,
			onAppendMessages,
			onAutoName,
			onCreateChat,
			onCreateProject,
			projectId,
			router,
			runPrompt,
		],
	);

	return (
		<div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-background">
			<header className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
				{activeSessionRow ? (
					<div className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
						<FolderOpen className="size-4 shrink-0 text-muted-foreground" />
						<span className="truncate">{activeSessionRow.name}</span>
						{activeChatSummary &&
						activeChatSummary.title !== activeSessionRow.name ? (
							<span className="truncate text-xs font-normal text-muted-foreground">
								/ {activeChatSummary.title}
							</span>
						) : null}
					</div>
				) : null}
				<div className="flex-1" />
				{projectId ? (
					<Button
						size="sm"
						variant="secondary"
						className="h-7 gap-1.5 text-xs"
						disabled={publishing || busy}
						onClick={() => void onPublish()}
					>
						<UploadCloud className="size-3.5" />
						<span className="hidden sm:inline">
							{publishing ? "Publishing…" : "Publish"}
						</span>
					</Button>
				) : null}
			</header>

			{hasThread || messages.length > 0 ? (
				<div className="flex shrink-0 border-b border-border lg:hidden">
					{(["chat", "preview"] as const).map((tab) => (
						<button
							key={tab}
							type="button"
							onClick={() => setMobileTab(tab)}
							className={cn(
								"flex-1 py-2 text-sm font-medium capitalize transition-colors",
								mobileTab === tab
									? "border-b-2 border-primary text-foreground"
									: "text-muted-foreground",
							)}
						>
							{tab}
						</button>
					))}
				</div>
			) : null}

			{!hasThread && messages.length === 0 ? (
				<div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-8 sm:px-6 sm:py-10">
					<div className="w-full max-w-2xl">
						<div className="mb-8 flex flex-col items-center text-center">
							<MatrixOrb
								size={64}
								state={activity ? "thinking" : "idle"}
								className="mb-5 h-16 w-16 shrink-0 gap-0 [&_[role=status]]:sr-only"
							/>
							<h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
								What are we building?
							</h1>
							<p className="mt-2 max-w-md text-pretty text-sm leading-relaxed text-muted-foreground">
								Describe a site or feature and watch it come to life.
							</p>
						</div>

						{activity && statusLine ? (
							<div className="mb-4">
								<AiStatus
									state={activity}
									label={statusLine}
									timer={false}
									className="justify-center"
								/>
							</div>
						) : null}

						<div className="rounded-2xl border border-border bg-card p-1 shadow-sm">
							<PromptBox
								value={prompt}
								onValueChange={setPrompt}
								onSubmit={(p) => void handleSubmit(p)}
								status={busy ? "streaming" : "idle"}
								placeholder={[
									"A football community hub with player profiles and drills…",
									"Minimal portfolio for a photographer with gallery and contact…",
									"SaaS landing page with pricing tiers and interactive FAQ…",
								]}
								hint={null}
								disabled={busy}
								className="w-full border-0 bg-transparent shadow-none"
							/>
						</div>
					</div>
				</div>
			) : (
				<div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:grid lg:grid-cols-2">
					<div
						className={cn(
							"min-h-0 flex-1 flex-col overflow-hidden lg:flex lg:border-r lg:border-border",
							mobileTab === "chat" ? "flex" : "hidden",
						)}
					>
						<div
							ref={chatScrollRef}
							className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-4"
						>
							<div className="mx-auto flex max-w-xl flex-col gap-4">
								{loadingChat ? (
									<AiStatus state="analyzing" label="Loading chat history…" timer={false} />
								) : (
									messages.map((m) => (
										<StudioChatMessage
											key={m.id}
											role={m.role}
											content={m.content}
											files={m.files}
										/>
									))
								)}
								{replyNotSaved ? (
									<p className="text-sm text-muted-foreground">
										No reply was saved for your last message. Send it again to retry.
									</p>
								) : null}
								{(activity || awaitingReply || streamText || rawStream || toolCalls.length > 0) && (
									<div className="space-y-2.5">
										{activity && statusLine ? (
											<AiStatus state={activity} label={statusLine} timer={false} />
										) : awaitingReply ? (
											<AiStatus
												state="analyzing"
												label="Waiting for the reply"
												elapsed={awaitingSeconds ?? undefined}
											/>
										) : null}
										{toolCalls.length > 0 ? (
											<div className="space-y-1.5">
												{toolCalls.map((call, index) => {
													const isRunning = call.status === "running";
													const isFailed = call.status === "failed";
													const argEntries = Object.entries(call.args);
													return (
														<div
															key={`${call.name}-${index}`}
															className={cn(
																"rounded-lg border px-3 py-2 transition-colors",
																isFailed
																	? "border-destructive/30 bg-destructive/5"
																	: isRunning
																		? "border-primary/30 bg-primary/5"
																		: "border-border bg-card/70",
															)}
														>
															<div className="flex items-center gap-2">
																{isRunning ? (
																	<Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
																) : isFailed ? (
																	<XCircle className="size-3.5 shrink-0 text-destructive" />
																) : (
																	<CheckCircle2 className="size-3.5 shrink-0 text-emerald-500" />
																)}
																<span className="font-mono text-xs font-medium text-foreground">
																	{call.name}
																</span>
																{argEntries.length > 0 ? (
																	<span className="truncate rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
																		{argEntries
																			.map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)
																			.join(", ")}
																	</span>
																) : null}
																<span className="ml-auto text-xs capitalize text-muted-foreground">
																	{call.status}
																</span>
															</div>
															{call.result ? (
																<p
																	className={cn(
																		"mt-1 line-clamp-3 whitespace-pre-wrap pl-5 font-mono text-xs",
																		isFailed ? "text-destructive/90" : "text-muted-foreground",
																	)}
																>
																	{call.result}
																</p>
															) : null}
														</div>
													);
												})}
											</div>
										) : null}
										{streamedFiles.length > 0 ? (
											<div className="flex flex-wrap gap-1.5">
												{streamedFiles.map((file) => (
													<span
														key={file}
														className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-xs text-foreground"
													>
														<FileCode2 className="size-3 shrink-0 text-primary" />
														{file}
													</span>
												))}
											</div>
										) : null}
										{streamText ? (
											<StreamingResponse
												text={streamText}
												status={streaming ? "streaming" : "done"}
												actions={false}
												className="text-sm"
											/>
										) : null}
										{rawStream ? (
											<div className="overflow-hidden rounded-xl border border-border bg-muted/40 shadow-xs">
												<div className="flex items-center justify-between border-b border-border/70 bg-muted/60 px-3 py-1.5">
													<div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
														<Code2 className="size-3.5 text-primary" />
														<span>Generated source</span>
													</div>
													{streaming ? (
														<span className="inline-flex items-center gap-1.5 text-xs text-primary">
															<span className="size-1.5 animate-pulse rounded-full bg-primary" />
															Streaming
														</span>
													) : null}
												</div>
												<pre
													ref={rawStreamRef}
													className={cn(
														"max-h-64 overflow-y-auto whitespace-pre-wrap break-words p-3 font-mono text-xs leading-relaxed text-foreground/90 transition-all duration-300",
														streamBlurring ? "opacity-75 blur-xs" : "opacity-100 blur-none",
													)}
												>
													{rawStream}
												</pre>
											</div>
										) : null}
									</div>
								)}
							</div>
						</div>
						<div className="shrink-0 border-t border-border p-3">
							<PromptBox
								value={prompt}
								onValueChange={setPrompt}
								onSubmit={(p) => void handleSubmit(p)}
								status={busy ? "streaming" : "idle"}
								placeholder="Ask for changes or describe the next section…"
								hint={null}
								disabled={busy || !projectId}
								className="w-full max-w-none"
							/>
						</div>
					</div>

					{(() => {
						const showPreview = Boolean(
							effectivePreview &&
								!busy &&
								!restartingSandbox &&
								phase !== "error",
						);
						const previewLoadingLabel = restartingSandbox
							? "Starting preview environment…"
							: busy
								? statusLine || "Building…"
								: phase === "error"
									? statusLine || "Build failed — send a follow-up prompt to fix."
									: statusLine || "Preview will appear here.";
						return (
							<div
								className={cn(
									"relative min-h-0 flex-1 flex-col overflow-hidden bg-muted/30 lg:flex",
									mobileTab === "preview" ? "flex" : "hidden",
									!showPreview && "items-center justify-center",
								)}
							>
								{showPreview ? (
									<iframe
										ref={iframeRef}
										title="Studio preview"
										src={effectivePreview!}
										onError={() => {
											if (projectId) {
												setRestartingSandbox(true);
												ensureLiveSandbox(projectId);
											}
										}}
										className="h-full w-full flex-1 border-0 bg-white"
									/>
								) : (
									<div className="flex flex-col items-center gap-4 px-6 text-center">
										<MatrixOrb
											size={56}
											state={busy || restartingSandbox ? "thinking" : "idle"}
											className="h-14 w-14 gap-0 opacity-90 [&_[role=status]]:sr-only"
										/>
										<p className="max-w-xs text-sm text-muted-foreground">
											{previewLoadingLabel}
										</p>
									</div>
								)}
							</div>
						);
					})()}
				</div>
			)}
		</div>
	);
}
