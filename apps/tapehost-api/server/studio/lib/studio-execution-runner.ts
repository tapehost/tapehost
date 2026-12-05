import { NextRequest } from "next/server";
import { POST as applyAiCode } from "../handlers/apply-ai-code-stream/route.js";
import { POST as generateAiCode } from "../handlers/generate-ai-code-stream/route.js";
import {
	claimStudioExecution,
	clearExecutionEventCache,
	flushExecutionEvents,
	getStudioExecution,
	queueExecutionEvent,
	updateStudioExecution,
} from "@/server/services/studio-execution-store";
import { appendStudioChatMessages } from "@/server/services/studio-session";
import { ensureProjectVercelSandbox } from "@/server/services/studio-vercel-sandbox";
import { runWithStudioActor, type StudioActor } from "../studio-actor.js";
import { readSseJsonLines } from "./studio-sse.js";

const readStudioRouteError = async (
	response: Response,
	fallback: string,
): Promise<string> => {
	const contentType = response.headers.get("content-type") ?? "";
	if (contentType.includes("application/json")) {
		try {
			const body = (await response.json()) as { error?: string; message?: string };
			return body.error ?? body.message ?? `${fallback}: HTTP ${response.status}`;
		} catch {
			return `${fallback}: HTTP ${response.status} (invalid JSON body)`;
		}
	}
	try {
		const text = (await response.text()).trim();
		return text.slice(0, 500) || `${fallback}: HTTP ${response.status}`;
	} catch {
		return `${fallback}: HTTP ${response.status}`;
	}
};
import { runStudioVerifyAgent } from "./studio-verify-agent.js";

const mirrorProgress =
	(executionId: string) =>
	(data: Record<string, unknown>) => {
		const type = String(data.type ?? "progress");
		queueExecutionEvent(executionId, type, data);
	};

// Queueing, the SSE attach and resume all trigger the runner; only one may run per execution in this process.
const runningExecutions = new Set<string>();

export const runStudioExecution = async (executionId: string) => {
	if (runningExecutions.has(executionId)) return;
	runningExecutions.add(executionId);
	try {
		await runStudioExecutionOnce(executionId);
	} finally {
		runningExecutions.delete(executionId);
	}
};

const runStudioExecutionOnce = async (executionId: string) => {
	const startedAtMs = Date.now();
	const log = (message: string) =>
		console.log(
			`[studio-execution] ${executionId} +${Date.now() - startedAtMs}ms ${message}`,
		);
	const execution = await getStudioExecution(executionId);
	if (!execution) {
		log("execution row not found");
		return;
	}
	log(`runner started (chat=${execution.chatId}, isEdit=${execution.isEdit}, step=${execution.checkpoint.step})`);

	const actor: StudioActor = {
		userId: execution.userId,
		organizationId: execution.organizationId,
		projectId: execution.projectId,
	};

	await runWithStudioActor(actor, async () => {
		const claimed = await claimStudioExecution(executionId);
		if (!claimed) {
			log("not claimed (already completed or failed)");
			return;
		}
		log("claimed, status=running");

		const emit = mirrorProgress(executionId);
		const fresh = await getStudioExecution(executionId);
		let checkpoint = fresh?.checkpoint ?? execution.checkpoint;

		try {
			if (checkpoint.step === "sandbox") {
				await updateStudioExecution(executionId, { phase: "sandbox" });
				await emit({ type: "status", message: "Starting preview environment…" });
				log("ensuring sandbox");
				const sandbox = await ensureProjectVercelSandbox(actor);
				log(`sandbox ready ${sandbox.sandboxId}`);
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
				log("generating");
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
					throw new Error(
						await readStudioRouteError(genResponse, "Generation failed"),
					);
				}
				const genContentType = genResponse.headers.get("content-type") ?? "";
				if (genContentType.includes("application/json")) {
					throw new Error(
						await readStudioRouteError(genResponse, "Generation failed"),
					);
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
				log("applying");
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
					throw new Error(await readStudioRouteError(applyResponse, "Apply failed"));
				}
				const applyContentType = applyResponse.headers.get("content-type") ?? "";
				if (applyContentType.includes("application/json")) {
					throw new Error(await readStudioRouteError(applyResponse, "Apply failed"));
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
				const runVerifyRound = async () => {
					let lastBuildError = "";
					const result = await runStudioVerifyAgent(actor, async (event) => {
						if (event.type === "tool" && event.name) {
							if (
								event.name === "run_build" &&
								event.status === "failed" &&
								event.result
							) {
								lastBuildError = event.result;
							}
							emit({
								type: "tool",
								name: event.name,
								status: event.status,
								result: event.result,
							});
						}
						if (event.type === "decision") {
							emit({
								type: "agent-decision",
								tool: event.name,
								reasoning: event.result,
							});
						}
					});
					return { ...result, lastBuildError };
				};

				emit({
					type: "status",
					message: "AI verifying build and preview…",
				});
				log("verifying");
				let verify = await runVerifyRound();

				// If npm run build failed, run one automatic fix-up edit pass with the exact build error and re-verify.
				if (!verify.verified && !verify.buildPassed && verify.lastBuildError) {
					log("build failed during verify, attempting automatic fix-up pass");
					emit({ type: "status", message: "Fixing build errors…" });
					const fixPrompt = `The previous code failed \`npm run build\` with:\n\n${verify.lastBuildError}\n\nFix the build errors in the project while preserving the user's original request: ${execution.prompt}`;
					const fixGenRes = await generateAiCode(
						new NextRequest("http://localhost/api/studio/generate-ai-code-stream", {
							method: "POST",
							headers: { "content-type": "application/json" },
							body: JSON.stringify({
								prompt: fixPrompt,
								isEdit: true,
								chatId: execution.chatId,
								assistantMessageId: execution.assistantMessageId,
							}),
						}),
					);
					if (fixGenRes.ok && fixGenRes.body) {
						let fixCode = "";
						await readSseJsonLines(fixGenRes.body, async (data) => {
							emit(data);
							if (data.type === "complete" && typeof data.generatedCode === "string") {
								fixCode = data.generatedCode;
							}
						});
						if (fixCode) {
							const fixApplyRes = await applyAiCode(
								new NextRequest("http://localhost/api/studio/apply-ai-code-stream", {
									method: "POST",
									headers: { "content-type": "application/json" },
									body: JSON.stringify({
										response: fixCode,
										isEdit: true,
										packages: [],
										skipProductionBuild: true,
									}),
								}),
							);
							if (fixApplyRes.ok && fixApplyRes.body) {
								await readSseJsonLines(fixApplyRes.body, async (data) => {
									emit(data);
									if (
										data.type === "file-complete" &&
										typeof data.fileName === "string" &&
										!appliedFiles.includes(data.fileName)
									) {
										appliedFiles.push(data.fileName);
									}
								});
								emit({
									type: "status",
									message: "Re-verifying build and preview…",
								});
								verify = await runVerifyRound();
							}
						}
					}
				}

				const files =
					appliedFiles.length > 0
						? appliedFiles
						: (generatedCode.match(/<file\s+path="([^"]+)">/g) ?? [])
								.map((m) => /path="([^"]+)"/.exec(m)?.[1] ?? "")
								.filter(Boolean);

				const buildPassed = verify.buildPassed;
				const previewOk = verify.previewOk;
				const verified = verify.verified;

				const cleanSummary =
					conversational && !conversational.includes("path=") && !conversational.includes("className=")
						? conversational
						: "";
				const aiContent = !verified
					? `Files updated, but verification did not pass (build=${buildPassed}, preview=${previewOk}).`
					: cleanSummary ||
						(files.length > 0
							? `Updated ${files.length} file${files.length === 1 ? "" : "s"} — build passed and preview is ready.`
							: "Build passed — preview is ready.");

				const assistantMessage = {
					id: execution.assistantMessageId,
					role: (verified ? "ai" : "error") as "ai" | "error",
					content: aiContent,
					files: files.length ? files : undefined,
				};

				await appendStudioChatMessages(execution.chatId, execution.organizationId, [
					assistantMessage,
				]);

				await flushExecutionEvents(executionId);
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
				log(`finished verified=${verified}`);
				emit({
					type: "execution-complete",
					verified,
					buildPassed,
					previewOk,
					assistantMessage,
					message: verified
						? "Build passed — preview ready"
						: "Verification failed",
				});
				await flushExecutionEvents(executionId);
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : "Execution failed";
			console.error(`[studio-execution] ${executionId} failed`, error);
			await updateStudioExecution(executionId, {
				status: "failed",
				phase: "failed",
				error: message,
				completedAt: new Date(),
			});
			emit({ type: "error", error: message });
			await flushExecutionEvents(executionId);
			await appendStudioChatMessages(execution.chatId, execution.organizationId, [
				{
					id: execution.assistantMessageId,
					role: "error",
					content: message,
				},
			]);
		} finally {
			await flushExecutionEvents(executionId);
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