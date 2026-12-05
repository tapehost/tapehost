"use client";

import { useCallback, useRef, useState } from "react";

const studioFetch = (projectId: string, path: string, body: unknown) =>
	fetch(`/api/studio${path}`, {
		method: "POST",
		credentials: "include",
		headers: {
			"Content-Type": "application/json",
			"x-tapehost-studio-project": projectId,
		},
		body: JSON.stringify(body),
	});

export type StudioChatLine = {
	id: string;
	role: "user" | "ai" | "system" | "error";
	content: string;
	files?: string[];
};

export type StudioCodegenPhase =
	| "idle"
	| "creating"
	| "sandbox"
	| "generating"
	| "applying"
	| "building"
	| "verifying"
	| "done"
	| "error";

async function readSseJson(
	response: Response,
	onData: (data: Record<string, unknown>) => void,
) {
	const reader = response.body?.getReader();
	if (!reader) throw new Error("No response body");
	const decoder = new TextDecoder();
	let buffer = "";
	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		buffer += decoder.decode(value, { stream: true });
		const lines = buffer.split("\n");
		buffer = lines.pop() ?? "";
		for (const line of lines) {
			if (!line.startsWith("data: ")) continue;
			try {
				onData(JSON.parse(line.slice(6)) as Record<string, unknown>);
			} catch {
				/* partial */
			}
		}
	}
}

const extractFilePaths = (code: string): string[] => {
	const paths: string[] = [];
	const regex = /<file\s+path="([^"]+)">/g;
	for (const match of code.matchAll(regex)) {
		const p = match[1]?.trim();
		if (p && !paths.includes(p)) paths.push(p);
	}
	return paths;
};

type StartExecutionInput = {
	projectId: string;
	chatId: string;
	prompt: string;
	isEdit: boolean;
	assistantMessageId: string;
	userMessage: StudioChatLine;
};

export function useStudioCodegen(
	ensureSandbox: (projectId: string) => Promise<{ url: string }>,
	startExecution: (
		input: StartExecutionInput,
	) => Promise<{ executionId: string; resumed?: boolean }>,
	onExecutionComplete?: () => Promise<void> | void,
) {
	const [phase, setPhase] = useState<StudioCodegenPhase>("idle");
	const [statusLine, setStatusLine] = useState<string>("");
	const [streamText, setStreamText] = useState("");
	const [rawStream, setRawStream] = useState("");
	const [streamedFiles, setStreamedFiles] = useState<string[]>([]);
	const [streaming, setStreaming] = useState(false);
	const [previewUrl, setPreviewUrl] = useState<string | null>(null);
	const [messages, setMessages] = useState<StudioChatLine[]>([]);
	const [toolCalls, setToolCalls] = useState(
		[] as Array<{
			name: string;
			status: "running" | "done" | "failed";
			args: Record<string, unknown>;
			result?: string;
		}>,
	);
	const appliedOnce = useRef(false);

	const provisionSandbox = useCallback(
		async (pid: string) => {
			setPhase("sandbox");
			setStatusLine("Starting preview environment…");
			const sandbox = await ensureSandbox(pid);
			setPreviewUrl(sandbox.url);
		},
		[ensureSandbox],
	);

	/** Opening a chat with a build: the sandbox may have expired, so bring the saved files back. */
	const restoreSandbox = useCallback(
		async (pid: string) => {
			setPhase("sandbox");
			setStatusLine("Restoring your site…");
			try {
				const sandbox = await ensureSandbox(pid);
				setPreviewUrl(sandbox.url);
				setPhase("idle");
				setStatusLine("");
			} catch (error) {
				setPhase("error");
				setStatusLine(
					error instanceof Error ? error.message : "Couldn't restore the site",
				);
			}
		},
		[ensureSandbox],
	);

	/** Logs one explicit tool call. A "running" call is closed by the next done/failed event with the same name. */
	const recordTool = useCallback(
		(
			name: string,
			status: "running" | "done" | "failed",
			args: Record<string, unknown> = {},
			result?: string,
		) => {
			setToolCalls((prev) => {
				const open = prev
					.map((t) => t.name === name && t.status === "running")
					.lastIndexOf(true);
				if (status !== "running" && open !== -1) {
					return prev.map((t, i) =>
						i === open ? { ...t, status, args: { ...t.args, ...args }, result } : t,
					);
				}
				return [...prev, { name, status, args, result }];
			});
			if (status === "running") {
				const labels: Record<string, string> = {
					read_files: "Reading project files",
					choose_files: "Choosing which files to change",
					locate_code: "Locating the code to change",
					install_packages: "Installing packages",
					write_files: "Writing files",
					run_commands: "Running setup commands",
					"npm run build": "Running npm run build",
				};
				setStatusLine(labels[name] ?? name);
			}
		},
		[],
	);

	const streamGeneration = useCallback(
		async (
			prompt: string,
			pid: string,
			isEdit: boolean,
			// When set, the server saves the reply to this chat even if we disconnect mid-stream.
			save?: { chatId: string; assistantMessageId: string },
		) => {
			setPhase("generating");
			setStreaming(true);
			setStatusLine("Generating");

			const response = await studioFetch(pid, "/generate-ai-code-stream", {
				prompt,
				isEdit,
				...save,
			});

			if (!response.ok) {
				const errBody = await response.text();
				throw new Error(errBody.slice(0, 200) || `HTTP ${response.status}`);
			}

			let generatedCode = "";
			let conversational = "";
			let completed = false;
			let failure: string | undefined;

			await readSseJson(response, (data) => {
				const type = data.type as string | undefined;
				if (type === "status" && typeof data.message === "string") {
					setStatusLine(data.message);
				}
				if (type === "execution-complete") {
				const msg = data.assistantMessage as StudioChatLine | undefined;
				if (msg && msg.id && msg.content) {
					setMessages((prev) =>
						prev.some((m) => m.id === msg.id) ? prev : [...prev, msg],
					);
				}
			}
			if (type === "error") {
					failure =
						typeof data.error === "string"
							? data.error
							: typeof data.message === "string"
								? data.message
								: "Generation failed";
				}
				if (type === "tool" && typeof data.name === "string") {
					const status = data.status as "running" | "done" | "failed";
					recordTool(
						data.name,
						status,
						(data.args ?? {}) as Record<string, unknown>,
						typeof data.result === "string" ? data.result : undefined,
					);
					// Lookup steps are finished once they report done or failed; the model is then generating.
					if (status !== "running") setStatusLine("Generating");
				}
				if (type === "conversation" && typeof data.text === "string") {
					const text = data.text
						.replace(/<package>[^<]*<\/package>/g, "")
						.replace(/<packages>[^<]*<\/packages>/g, "")
						.trim();
					if (
						text &&
						!text.includes("<file") &&
						!text.includes("className=")
					) {
						conversational += `${text} `;
						setStreamText(conversational.trim());
					}
				}
				if (type === "stream" && typeof data.text === "string") {
					generatedCode += data.text;
					setRawStream(generatedCode);
					const files = extractFilePaths(generatedCode);
					if (files.length > 0) {
						setStreamedFiles(files);
						setStatusLine(`Writing ${files[files.length - 1]}`);
					}
				}
				if (type === "complete" && typeof data.generatedCode === "string") {
					generatedCode = data.generatedCode;
					completed = true;
				}
			});

			setStreaming(false);
			// Never report success for a stream that ended without its result.
			if (failure) throw new Error(failure);
			if (!completed) throw new Error("The model stopped before finishing. Please try again.");
			return { generatedCode, conversational: conversational.trim() };
		},
		[recordTool],
	);

	const applyCode = useCallback(async (code: string, pid: string) => {
		setPhase("applying");
		setStatusLine("Applying files to preview…");
		const response = await studioFetch(pid, "/apply-ai-code-stream", {
			response: code,
			isEdit: appliedOnce.current,
			packages: [],
		});
		if (!response.ok) {
			throw new Error(`Apply failed: ${response.statusText}`);
		}
		const appliedFiles: string[] = [];
		let installing = false;
		let wroteFiles = false;
		let ranCommands = false;
		let buildPassed = true;
		let buildError: string | undefined;

		await readSseJson(response, (data) => {
			if (data.type === "step" && Array.isArray(data.packages)) {
				installing = true;
				recordTool("install_packages", "running", { packages: data.packages });
			}
			if (data.type === "step" && data.step === 2) {
				if (installing) recordTool("install_packages", "done");
				const files = Array.isArray(data.files) ? data.files : [];
				wroteFiles = files.length > 0;
				recordTool(
					"write_files",
					wroteFiles ? "running" : "failed",
					{ files },
					wroteFiles ? undefined : "The model returned no files to write",
				);
			}
			if (data.type === "step" && data.step === 3) {
				ranCommands = true;
				recordTool("run_commands", "running", { count: data.count });
			}
			if (data.type === "build-start" && ranCommands) {
				recordTool("run_commands", "done");
			}
			if (data.type === "file-error") {
				recordTool(
					"write_file",
					"failed",
					{ path: data.fileName },
					typeof data.error === "string" ? data.error : undefined,
				);
			}
			if (
				data.type === "file-complete" &&
				typeof data.fileName === "string"
			) {
				if (!appliedFiles.includes(data.fileName)) {
					appliedFiles.push(data.fileName);
					setStreamedFiles([...appliedFiles]);
				}
				recordTool(
					"write_file",
					"done",
					{ path: data.fileName },
					typeof data.action === "string" ? data.action : undefined,
				);
			}
			if (data.type === "build-start") {
				setPhase("building");
				recordTool("npm run build", "running");
			}
			if (data.type === "build-success") {
				buildPassed = true;
				recordTool("npm run build", "done");
			}
			if (data.type === "build-error") {
				buildPassed = false;
				buildError =
					typeof data.error === "string" ? data.error : "Build failed";
				recordTool("npm run build", "failed", {}, buildError);
			}
			if (data.type === "complete") {
				if (wroteFiles) recordTool("write_files", "done");
				if (typeof data.buildPassed === "boolean") {
					buildPassed = data.buildPassed;
				}
				if (typeof data.buildError === "string") {
					buildError = data.buildError;
				}
			}
		});

		appliedOnce.current = true;
		return { appliedFiles, buildPassed, buildError };
	}, [recordTool]);

	const beginPrompt = useCallback((prompt: string, status: string) => {
		const userMsg: StudioChatLine = {
			id: `u-${Date.now()}`,
			role: "user",
			content: prompt,
		};
		setMessages((prev) => [...prev, userMsg]);
		setToolCalls([]);
		setStreamText("");
		setRawStream("");
		setStreamedFiles([]);
		setPhase("creating");
		setStatusLine(status);
		return userMsg;
	}, []);

	const failPrompt = useCallback((error: unknown) => {
		const msg = error instanceof Error ? error.message : "Something went wrong";
		setPhase("error");
		setStreaming(false);
		setStatusLine(msg);
		setMessages((prev) => [
			...prev,
			{ id: `e-${Date.now()}`, role: "error", content: msg },
		]);
	}, []);

	const applyExecutionPayload = useCallback(
		(data: Record<string, unknown>) => {
			const type = data.type as string | undefined;
			if (type === "status" && typeof data.message === "string") {
				setStatusLine(data.message);
			}
			if (type === "sandbox-ready" && typeof data.previewUrl === "string") {
				setPreviewUrl(data.previewUrl);
				setPhase("sandbox");
			}
			if (type === "stream" && typeof data.text === "string") {
				setStreaming(true);
				setPhase("generating");
				setRawStream((prev) => prev + data.text);
			}
			if (type === "tool" && typeof data.name === "string") {
				const status = data.status as "running" | "done" | "failed" | undefined;
				const toolName =
					data.name === "run_build" ? "npm run build" : data.name;
				if (status) {
					recordTool(
						toolName,
						status,
						{},
						typeof data.result === "string" ? data.result : undefined,
					);
				}
				if (data.name === "run_build") setPhase("building");
				if (data.name === "check_preview_live" || data.name === "fetch_site_snapshot") {
					setPhase("verifying");
				}
			}
			if (type === "build-start") {
				setPhase("building");
				recordTool("npm run build", "running");
			}
			if (type === "build-success") recordTool("npm run build", "done");
			if (type === "build-error") {
				recordTool(
					"npm run build",
					"failed",
					{},
					typeof data.error === "string" ? data.error : undefined,
				);
			}
			if (type === "file-complete" && typeof data.fileName === "string") {
				setPhase("applying");
				setStreamedFiles((prev) =>
					prev.includes(data.fileName as string)
						? prev
						: [...prev, data.fileName as string],
				);
			}
			if (type === "execution-complete") {
				const msg = data.assistantMessage as StudioChatLine | undefined;
				if (msg && msg.id && msg.content) {
					setMessages((prev) =>
						prev.some((m) => m.id === msg.id) ? prev : [...prev, msg],
					);
				}
			}
			if (type === "error") {
				throw new Error(
					typeof data.error === "string"
						? data.error
						: "Execution failed",
				);
			}
		},
		[recordTool, setPreviewUrl],
	);

	const attachToExecution = useCallback(
		async (
			executionId: string,
			pid: string,
			afterSeq = 0,
			onComplete?: () => Promise<void> | void,
		) => {
			setStreaming(true);
			setToolCalls([]);
			const response = await fetch(
				`/api/studio/execution-stream?executionId=${encodeURIComponent(executionId)}&afterSeq=${afterSeq}`,
				{
					credentials: "include",
					headers: { "x-tapehost-studio-project": pid },
				},
			);
			if (!response.ok) {
				throw new Error(`Execution stream failed: ${response.status}`);
			}
			let verified = true;
			await readSseJson(response, (data) => {
				if (data.type === "execution-event") {
					const payload = (data.payload ?? {}) as Record<string, unknown>;
					applyExecutionPayload(payload);
					return;
				}
				if (data.type === "execution-done") {
					verified = data.status === "completed";
					const message =
						typeof data.error === "string"
							? data.error
							: verified
								? "Build passed — preview ready"
								: "Verification failed";
					setStatusLine(message);
					setPhase(verified ? "done" : "error");
				}
			});
			setStreaming(false);
			appliedOnce.current = true;
			await onComplete?.();
			await onExecutionComplete?.();
			return verified;
		},
		[applyExecutionPayload, onExecutionComplete],
	);

	const runPrompt = useCallback(
		async (
			prompt: string,
			pid: string,
			chatId: string | null,
			onPersist?: (newLines: StudioChatLine[]) => Promise<void> | void,
			existingUserMsg?: StudioChatLine,
		) => {
			const userMsg = existingUserMsg ?? beginPrompt(prompt, "Saving message…");
			const assistantMessageId = `a-${Date.now()}`;

			try {
				if (!chatId) {
					throw new Error("Chat is required before running a prompt");
				}
				setPhase("creating");
				setStatusLine("Queuing server execution…");
				// startExecution persists userMessage on the server, so skip a separate appendMessages roundtrip
				// (which also avoids tRPC batching it behind autoName).
				const { executionId } = await startExecution({
					projectId: pid,
					chatId,
					prompt,
					isEdit: appliedOnce.current,
					assistantMessageId,
					userMessage: userMsg,
				});
				await attachToExecution(executionId, pid, 0);
			} catch (error) {
				setPhase("error");
				setStreaming(false);
				const msg =
					error instanceof Error ? error.message : "Something went wrong";
				setStatusLine(msg);
				const errMsg: StudioChatLine = {
					id: assistantMessageId,
					role: "error",
					content:
						msg.includes("403") || msg.includes("Not authorized")
							? `${msg}\n\nRefresh Vercel sandbox auth (VERCEL_OIDC_TOKEN or VERCEL_TOKEN in tapehost-api .env).`
							: msg,
				};
				setMessages((prev) => [...prev, errMsg]);
				await onPersist?.([userMsg, errMsg]);
			}
		},
		[attachToExecution, beginPrompt, startExecution],
	);

	const resetThread = useCallback(
		(initialMessages: StudioChatLine[] = [], hasExistingBuild = false) => {
			setMessages(initialMessages);
			setStreamText("");
			setRawStream("");
			setStreamedFiles([]);
			setToolCalls([]);
			setStreaming(false);
			setPhase("idle");
			setStatusLine("");
			appliedOnce.current = hasExistingBuild;
		},
		[],
	);

	return {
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
	};
}
