"use client";

import { StreamingResponse } from "@/components/ui/streaming-response";
import { cn } from "@/lib/utils";

type Props = {
	role: "user" | "ai" | "system" | "error";
	content: string;
};

export function StudioChatMessage({ role, content }: Props) {
	if (role === "user") {
		return (
			<div className="flex justify-end">
				<div className="max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">
					{content}
				</div>
			</div>
		);
	}

	if (role === "ai") {
		return (
			<div className="max-w-full text-sm">
				<StreamingResponse
					text={content}
					status="done"
					actions={false}
					className="text-foreground"
				/>
			</div>
		);
	}

	return (
		<div
			className={cn(
				"max-w-full rounded-lg px-3 py-2 text-sm",
				role === "error"
					? "border border-destructive/30 bg-destructive/10 text-destructive"
					: "bg-muted text-muted-foreground",
			)}
		>
			{content}
		</div>
	);
}