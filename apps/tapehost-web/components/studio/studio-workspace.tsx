import {
	StudioWorkspace,
	type StudioPublishPayload,
	type StudioWorkspaceProps,
} from "@tapehost-studio/components/studio/StudioWorkspace";
import { StudioChatMessage } from "@/components/studio/studio-chat-message";
import { StudioPromptComposer } from "@/components/studio/studio-prompt-composer";
export type { StudioPublishPayload };

type Props = Omit<StudioWorkspaceProps, "embedded"> & {
	onPublish: NonNullable<StudioWorkspaceProps["onPublish"]>;
};

/** Studio generation UI embedded in the Tapehost dashboard (same React tree, no iframe). */
export function DashboardStudioWorkspace({
	onPublish,
	routePath = "/studio",
	emptyState,
	publishing,
}: Props) {
	return (
		<div className="tapehost-studio-embed tapehost-studio-embed--host-themed flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden rounded-lg border border-border bg-background">
			<StudioWorkspace
				embedded
				emptyState={emptyState}
				onPublish={onPublish}
				publishing={publishing}
				routePath={routePath}
				PromptComposer={StudioPromptComposer}
				ChatMessage={StudioChatMessage}
			/>
			<p className="shrink-0 border-t border-border px-2 py-1 text-center text-[10px] text-muted-foreground">
				UI components by{" "}
				<a
					href="https://www.rareui.com/components"
					target="_blank"
					rel="noopener noreferrer"
					className="underline underline-offset-2 hover:text-foreground"
				>
					Rare UI
				</a>
			</p>
		</div>
	);
}