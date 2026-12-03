import { getStudioActor, type StudioActor } from "./studio-actor.js";
import type { VercelProvider } from "./sandbox/vercel-provider.js";
import type { ConversationState } from "./types/conversation.js";
import type { SandboxState } from "./types/sandbox.js";

/** In-memory state for one project's sandbox and chat; keyed by organization and project. */
export type StudioRuntimeState = {
	activeSandboxProvider: VercelProvider | null;
	sandboxData: { sandboxId: string; url: string } | null;
	existingFiles: Set<string>;
	sandboxState: SandboxState;
	conversationState: ConversationState | null;
};

const runtimes = new Map<string, StudioRuntimeState>();

const runtimeKey = (actor: StudioActor): string =>
	`${actor.organizationId}:${actor.projectId}`;

export const getStudioRuntime = (): StudioRuntimeState => {
	const key = runtimeKey(getStudioActor());
	let rt = runtimes.get(key);
	if (!rt) {
		rt = {
			activeSandboxProvider: null,
			sandboxData: null,
			existingFiles: new Set(),
			sandboxState: { fileCache: null },
			conversationState: null,
		};
		runtimes.set(key, rt);
	}
	return rt;
};

export const clearStudioRuntime = (actor: StudioActor): void => {
	runtimes.delete(runtimeKey(actor));
};
