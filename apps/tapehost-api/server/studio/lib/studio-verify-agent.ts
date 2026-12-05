import { generateObject } from "ai";
import { z } from "zod";
import { studioModel } from "../config.js";
import { createOpenRouter } from "./openrouter.js";
import {
	executeStudioAgentTool,
	STUDIO_AGENT_TOOL_NAMES,
	type StudioAgentToolName,
} from "./studio-agent-tools.js";
import type { StudioActor } from "../studio-actor.js";

const decisionSchema = z.object({
	tool: z.enum([
		"get_sandbox_status",
		"restart_sandbox",
		"run_build",
		"check_preview_live",
		"fetch_site_snapshot",
		"diagnose_sandbox",
		"finish",
	]),
	reasoning: z.string(),
	finishVerified: z.boolean().optional(),
});

export type VerifyAgentEvent = {
	type: "tool" | "decision" | "complete";
	name?: string;
	status?: "running" | "done" | "failed";
	result?: string;
	verified?: boolean;
	buildPassed?: boolean;
	previewOk?: boolean;
};

const verifySystemPrompt = `You operate Tapehost Studio after code was applied to a Vite sandbox.
Your job is to confirm the site is healthy before telling the user the preview is ready.

You MUST decide which tool to call next. Available tools:
${STUDIO_AGENT_TOOL_NAMES.join(", ")}, and finish when done.

Rules:
- Start by checking sandbox status and preview liveness.
- Run \`run_build\` when you need to verify production build (do not assume build ran earlier).
- If preview is down, try restart_sandbox then check again.
- Use fetch_site_snapshot to confirm the page renders meaningful HTML (not blank/error).
- Call finish only when build passed AND preview is live AND HTML looks like a real page.
- If you cannot fix after several tool rounds, call finish with finishVerified=false.`;

export const runStudioVerifyAgent = async (
	actor: StudioActor,
	onEvent: (event: VerifyAgentEvent) => void | Promise<void>,
	options?: { maxRounds?: number },
) => {
	const maxRounds = options?.maxRounds ?? 8;
	const history: string[] = [];
	let buildPassed = false;
	let previewOk = false;
	let verified = false;

	for (let round = 0; round < maxRounds; round++) {
		const { object } = await generateObject({
			model: createOpenRouter()(studioModel),
			schema: decisionSchema,
			system: verifySystemPrompt,
			prompt: `Round ${round + 1}/${maxRounds}. Prior results:\n${history.join("\n") || "(none)"}`,
		});

		await onEvent({
			type: "decision",
			name: object.tool,
			result: object.reasoning,
		});

		if (object.tool === "finish") {
			verified = object.finishVerified === true;
			break;
		}

		const toolName = object.tool as StudioAgentToolName;
		await onEvent({ type: "tool", name: toolName, status: "running" });
		const toolResult = await executeStudioAgentTool(actor, toolName);
		history.push(`${toolName}: ${toolResult.summary}`);

		if (toolName === "run_build" && toolResult.ok) buildPassed = true;
		if (
			(toolName === "check_preview_live" || toolName === "fetch_site_snapshot") &&
			toolResult.ok
		) {
			previewOk = true;
		}

		await onEvent({
			type: "tool",
			name: toolName,
			status: toolResult.ok ? "done" : "failed",
			result: toolResult.summary,
		});

		if (buildPassed && previewOk && toolName === "fetch_site_snapshot") {
			verified = true;
			break;
		}
	}

	if (!verified && buildPassed && previewOk) verified = true;

	await onEvent({
		type: "complete",
		verified,
		buildPassed,
		previewOk,
	});

	return { verified, buildPassed, previewOk };
};