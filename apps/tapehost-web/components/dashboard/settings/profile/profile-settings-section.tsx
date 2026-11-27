import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Props = {
	title: string;
	description: string;
	children: ReactNode;
	footer?: ReactNode;
	className?: string;
};

/** Vercel-inspired settings row: copy left, control right. */
export const ProfileSettingsSection = ({
	title,
	description,
	children,
	footer,
	className,
}: Props) => (
	<div
		className={cn(
			"overflow-hidden rounded-lg border bg-card text-card-foreground",
			className,
		)}
	>
		<div className="flex flex-col gap-6 p-6 lg:flex-row lg:items-start lg:justify-between">
			<div className="shrink-0 space-y-1 lg:w-80">
				<h3 className="text-sm font-medium leading-none">{title}</h3>
				<p className="text-sm text-muted-foreground">{description}</p>
			</div>
			<div className="min-w-0 flex-1 lg:max-w-xl">{children}</div>
		</div>
		{footer ? (
			<div className="flex flex-col gap-2 border-t bg-muted/15 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
				{footer}
			</div>
		) : null}
	</div>
);