import { NextRequest } from "next/server";
import {
	getStudioExecution,
	listExecutionEventsSince,
} from "@/server/services/studio-execution-store";
import { resumeStudioExecution } from "@/server/services/studio-execution";
import { getStudioActor } from "../../studio-actor.js";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
	const executionId = request.nextUrl.searchParams.get("executionId")?.trim();
	if (!executionId) {
		return new Response(JSON.stringify({ error: "executionId required" }), {
			status: 400,
		});
	}

	const actor = getStudioActor();
	const execution = await getStudioExecution(executionId);
	if (!execution || execution.projectId !== actor.projectId) {
		return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
	}

	await resumeStudioExecution(executionId, actor.organizationId);

	const encoder = new TextEncoder();
	let afterSeq = Number(request.nextUrl.searchParams.get("afterSeq") ?? "0");
	let closed = false;

	const stream = new ReadableStream({
		async start(controller) {
			const send = (data: Record<string, unknown>) => {
				if (closed) return;
				controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
			};

			try {
			const pushEvents = async () => {
				const events = await listExecutionEventsSince(executionId, afterSeq);
				for (const event of events) {
					afterSeq = event.seq;
					send({
						type: "execution-event",
						seq: event.seq,
						eventType: event.type,
						payload: event.payload,
					});
				}
				const latest = await getStudioExecution(executionId);
				if (latest?.status === "completed" || latest?.status === "failed") {
					send({
						type: "execution-done",
						status: latest.status,
						result: latest.result,
						error: latest.error,
					});
					return true;
				}
				return false;
			};

			send({ type: "attached", executionId, afterSeq });

			let done = await pushEvents();
			while (!done && !closed) {
				await new Promise((r) => setTimeout(r, 1500));
				done = await pushEvents();
			}
			controller.close();
			} catch (error) {
				const message =
					error instanceof Error ? error.message : "Execution stream failed";
				send({ type: "error", error: message });
				send({
					type: "execution-done",
					status: "failed",
					error: message,
				});
				controller.close();
			}
		},
		cancel() {
			closed = true;
		},
	});

	return new Response(stream, {
		headers: {
			"Content-Type": "text/event-stream",
			"Cache-Control": "no-cache, no-transform",
			Connection: "keep-alive",
		},
	});
}