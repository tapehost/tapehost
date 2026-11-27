"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type Props = {
	children: ReactNode;
	onClick?: () => void;
	isLoading?: boolean;
	disabled?: boolean;
	lastUsed?: boolean;
	className?: string;
};

export const AuthMethodButton = ({
	children,
	onClick,
	isLoading,
	disabled,
	lastUsed,
	className,
}: Props) => (
	<div className="relative w-full">
		<Button
			type="button"
			variant="outline"
			className={cn(
				"relative h-11 w-full gap-2.5 rounded-xl border-border/80 bg-background font-medium shadow-sm",
				className,
			)}
			onClick={onClick}
			isLoading={isLoading}
			disabled={disabled}
		>
			{children}
		</Button>
		{lastUsed ? (
			<span className="pointer-events-none absolute -right-1 -top-2 rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-medium text-secondary-foreground">
				Last used
			</span>
		) : null}
	</div>
);