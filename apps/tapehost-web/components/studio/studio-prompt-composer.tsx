"use client";

import type { PromptEffort } from "@/components/ui/prompt-box";
import { PromptBox } from "@/components/ui/prompt-box";
import { AiStatus, type AiStatusState } from "@/components/ui/ai-status";

export type StudioPromptComposerProps = {
	value: string;
	onChange: (value: string) => void;
	onSubmit: (message: string) => void;
	disabled?: boolean;
	isGenerating?: boolean;
	statusState?: AiStatusState;
};

const BUILD_EFFORT: PromptEffort[] = [
	{ id: "build", label: "Generate", color: "hsl(var(--primary))" },
];

export function StudioPromptComposer({
	value,
	onChange,
	onSubmit,
	disabled = false,
	isGenerating = false,
	statusState = "writing",
}: StudioPromptComposerProps) {
	return (
		<div className="flex w-full flex-col gap-2">
			{isGenerating ? (
				<AiStatus state={statusState} className="px-1" />
			) : null}
			<PromptBox
				value={value}
				onValueChange={onChange}
				onSubmit={(text) => {
					onSubmit(text);
				}}
				status={isGenerating ? "streaming" : "idle"}
				efforts={BUILD_EFFORT}
				placeholder="Describe what you want to build..."
				hint={null}
				disabled={disabled}
				className="w-full max-w-none shadow-sm"
				inputProps={{ className: "text-sm" }}
			/>
		</div>
	);
}