import type { ComponentType, ReactNode } from "react";

export type StudioPublishPayload = {
	projectName: string;
	files: { path: string; content: string }[];
	buildPath: string;
	branch: string;
};

export type StudioPromptComposerProps = {
	value: string;
	onChange: (value: string) => void;
	onSubmit: (message: string) => void;
	disabled?: boolean;
	isGenerating?: boolean;
};

export type StudioChatMessageProps = {
	role: "user" | "ai" | "system" | "error";
	content: string;
};

export type StudioWorkspaceProps = {
	embedded?: boolean;
	onPublish?: (payload: StudioPublishPayload) => void | Promise<void>;
	routePath?: string;
	/** Shown in the main pane before the first user message (Tapehost embed). */
	emptyState?: ReactNode;
	publishing?: boolean;
	PromptComposer?: ComponentType<StudioPromptComposerProps>;
	ChatMessage?: ComponentType<StudioChatMessageProps>;
};