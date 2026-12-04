import type { StudioChatMessageRecord } from "@/server/db/schema/studio-chat";

/**
 * Upserts by message id: an incoming message replaces the stored one with the same id
 * (in place), otherwise it is appended. Both the server (on generation complete) and the
 * client (with the build outcome) write the same assistant message id, so saves never duplicate.
 */
export const mergeChatMessages = (
	existing: StudioChatMessageRecord[],
	incoming: StudioChatMessageRecord[],
): StudioChatMessageRecord[] => {
	const merged = [...existing];
	for (const message of incoming) {
		const index = merged.findIndex((m) => m.id === message.id);
		if (index === -1) merged.push(message);
		else merged[index] = message;
	}
	return merged;
};
