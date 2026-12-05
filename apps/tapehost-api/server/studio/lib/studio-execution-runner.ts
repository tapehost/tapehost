import { NextRequest } from "next/server";
import { POST as applyAiCode } from "../handlers/apply-ai-code-stream/route.js";
import { POST as generateAiCode } from "../handlers/generate-ai-code-stream/route.js";
import {
	appendExecutionEvent,
	claimStudioExecution,
	clearExecutionEventCache,
	getStudioExecution,
	updateStudioExecution,
} from "@/server/services/studio-execution-store";
import { appendStudioChatMessages } from "@/server/services/studio-session";
import { ensureProjectVercelSandbox } from "@/server/services/studio-vercel-sandbox";
import { runWithStudioActor, type StudioActor } from "../studio-actor.js";
import { readSseJsonLines } from "./studio-sse.js";
import { runStudioVerifyAgent } from "./studio-verify-agent.js";

const mirrorProgress =
	(executionId: string) =>
	async (data: Record<string, unknown>) => {
		const type = String(data.type ?? "progress");
		await appendExecutionEvent(executionId, type, data);
	};

export const runStudioExecution = async (executionId: string) => {
	const execution = await getStudioExecution(executionId);
	if (!execution) return;

	const actor: StudioActor = {
		userId: execution.userId,
		organizationId: execution.organizationId,
		projectId: execution.projectId,
	};

	await runWithStudioActor(actor, async () => {
		const claimed = await claimStudioExecution(executionId);
		if (!claimed) return;

		const emit = mirrorProgress(executionId);
		const fresh = await getStudioExecution(executionId);
		let checkpoint = fresh?.checkpoint ?? execution.checkpoint;

		try {
			if (checkpoint.step === "sandbox") {
				await updateStudioExecution(executionId, { phase: "sandbox" });
				await emit({ type: "status", message: "Starting preview environment…" });
				const sandbox = await ensureProjectVercelSandbox(actor);
				await emit({
					type: "sandbox-ready",
					previewUrl: sandbox.url,
					sandboxId: sandbox.sandboxId,
				});
				checkpoint = { ...checkpoint, step: "generate" };
				await updateStudioExecution(executionId, {
					phase: "generating",
					checkpoint,
				});
			}

			let generatedCode = checkpoint.generatedCode ?? "";
			let conversational = checkpoint.conversational ?? "";

			if (checkpoint.step === "generate" && !generatedCode) {
				await emit({ type: "status", message: "Generating" });
				const genResponse = await generateAiCode(
					new NextRequest("http://localhost/api/studio/generate-ai-code-stream", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({
							prompt: execution.prompt,
							isEdit: execution.isEdit,
							chatId: execution.chatId,
							assistantMessageId: execution.assistantMessageId,
						}),
					}),
				);
				if (!genResponse.ok || !genResponse.body) {
					throw new Error(`Generation failed: HTTP ${genResponse.status}`);
				}
				let completed = false;
				await readSseJsonLines(genResponse.body, async (data) => {
					await emit(data);
					if (data.type === "complete" && typeof data.generatedCode === "string") {
						generatedCode = data.generatedCode;
						completed = true;
					}
					if (data.type === "conversation" && typeof data.text === "string") {
						conversational += `${data.text} `;
					}
					if (data.type === "error") {
						throw new Error(
							String(data.error ?? data.message ?? "Generation failed"),
						);
					}
				});
				if (!completed || !generatedCode) {
					throw new Error("Generation ended without code");
				}
				checkpoint = {
					...checkpoint,
					step: "apply",
					generatedCode,
					conversational: conversational.trim(),
				};
				await updateStudioExecution(executionId, {
					phase: "applying",
					checkpoint,
				});
			} else if (checkpoint.step === "generate" && generatedCode) {
				checkpoint = { ...checkpoint, step: "apply" };
			}

			const appliedFiles: string[] = [];

			if (checkpoint.step === "apply" && !checkpoint.applyCompleted) {
				await emit({ type: "status", message: "Applying files to preview…" });
				const applyResponse = await applyAiCode(
					new NextRequest("http://localhost/api/studio/apply-ai-code-stream", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({
							response: generatedCode,
							isEdit: execution.isEdit,
							packages: [],
							skipProductionBuild: true,
						}),
					}),
				);
				if (!applyResponse.ok || !applyResponse.body) {
					throw new Error(`Apply failed: HTTP ${applyResponse.status}`);
				}
				await readSseJsonLines(applyResponse.body, async (data) => {
					await emit(data);
					if (
						data.type === "file-complete" &&
						typeof data.fileName === "string"
					) {
						if (!appliedFiles.includes(data.fileName)) {
							appliedFiles.push(data.fileName);
						}
					}
				});
				checkpoint = {
					...checkpoint,
					step: "verify",
					applyCompleted: true,
				};
				await updateStudioExecution(executionId, {
					phase: "verifying",
					checkpoint,
					result: { appliedFiles },
				});
			} else if (checkpoint.step === "apply") {
				checkpoint = { ...checkpoint, step: "verify", applyCompleted: true };
			}

			if (checkpoint.step === "verify") {
				await emit({
					type: "status",
					message: "AI verifying build and preview…",
				});
				const verify = await runStudioVerifyAgent(actor, async (event) => {
					if (event.type === "tool" && event.name) {
						await emit({
							type: "tool",
							name: event.name,
							status: event.status,
							result: event.result,
						});
					}
					if (event.type === "decision") {
						await emit({
							type: "agent-decision",
							tool: event.name,
							reasoning: event.result,
						});
					}
				});

				const files =
					appliedFiles.length > 0
						? appliedFiles
						: (generatedCode.match(/<file\s+path="([^"]+)">/g) ?? [])
								.map((m) => /path="([^"]+)"/.exec(m)?.[1] ?? "")
								.filter(Boolean);

				const buildPassed = verify.buildPassed;
				const previewOk = verify.previewOk;
				const verified = verify.verified;

				const aiContent = !verified
					? `Files updated, but verification did not pass (build=${buildPassed}, preview=${previewOk}).`
					: conversational ||
						(files.length > 0
							? `Updated ${files.length} file${files.length === 1 ? "" : "s"} — verified.`
							: "Done.");

				await appendStudioChatMessages(execution.chatId, execution.organizationId, [
					{
						id: execution.assistantMessageId,
						role: verified ? "ai" : "error",
						content: aiContent,
						files: files.length ? files : undefined,
					},
				]);

				await updateStudioExecution(executionId, {
					status: verified ? "completed" : "failed",
					phase: verified ? "completed" : "failed",
					checkpoint: { step: "done" },
					result: {
						appliedFiles: files,
						buildPassed,
						previewOk,
						verified,
					},
					error: verified ? null : "Verification failed",
					completedAt: new Date(),
				});
				await emit({
					type: "execution-complete",
					verified,
					buildPassed,
					previewOk,
					message: verified
						? "Build passed — preview ready"
						: "Verification failed",
				});
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : "Execution failed";
			await updateStudioExecution(executionId, {
				status: "failed",
				phase: "failed",
				error: message,
				completedAt: new Date(),
			});
			await emit({ type: "error", error: message });
			await appendStudioChatMessages(execution.chatId, execution.organizationId, [
				{
					id: execution.assistantMessageId,
					role: "error",
					content: message,
				},
			]);
		} finally {
			clearExecutionEventCache(executionId);
		}
	});
};

export const kickStudioExecution = (executionId: string) => {
	void runStudioExecution(executionId).catch((error) => {
		console.error("[studio-execution] runner failed", executionId, error);
	});
};

export const studioExecutionTickUrl = (baseUrl: string, executionId: string) =>
	`${baseUrl.replace(/\/$/, "")}/internal/studio-execution/run/${executionId}`;