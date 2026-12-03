"use client";

import { FileCode2 } from "lucide-react";
import { StreamingResponse } from "@/components/ui/streaming-response";
import { cn } from "@/lib/utils";

type Props = {
	role: "user" | "ai" | "system" | "error";
	content: string;
	files?: string[];
};

export function StudioChatMessage({ role, content, files }: Props) {
	if (role === "user") {
		return (
			<div className="flex justify-end">
				<div className="max-w-md rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground shadow-sm">
					{content}
				</div>
			</div>
		);
	}

	if (role === "ai") {
		return (
			<div className="max-w-full space-y-2 text-sm">
				<StreamingResponse
					text={content}
					status="done"
					actions={false}
					className="text-foreground"
				/>
				{files && files.length > 0 ? (
					<div className="flex flex-wrap gap-1.5 pt-1">
						{files.map((file) => (
							<span
								key={file}
								className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono text-xs text-muted-foreground"
							>
								<FileCode2 className="size-3 shrink-0" />
								{file}
							</span>
						))}
					</div>
				) : null}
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
