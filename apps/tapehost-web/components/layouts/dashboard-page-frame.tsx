import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Flat dashboard content — no outer card chrome. */
export const DashboardPageFrame = ({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) => (
	<div className={cn("flex w-full flex-col gap-6 p-2.5 sm:p-6", className)}>
		{children}
	</div>
);