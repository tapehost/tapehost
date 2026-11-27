import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type Props = {
	className?: string;
	/** Wider title block for list/detail pages */
	dense?: boolean;
};

export const PageContentSkeleton = ({ className, dense }: Props) => (
	<div className={cn("flex w-full flex-col gap-6", className)}>
		<div className="flex flex-col gap-2">
			<Skeleton className={cn("h-8", dense ? "w-48" : "w-64")} />
			<Skeleton className="h-4 w-full max-w-md" />
		</div>
		<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			<Skeleton className="h-28 rounded-lg" />
			<Skeleton className="h-28 rounded-lg" />
			<Skeleton className="hidden h-28 rounded-lg lg:block" />
		</div>
		<Skeleton className="h-48 w-full rounded-lg" />
	</div>
);