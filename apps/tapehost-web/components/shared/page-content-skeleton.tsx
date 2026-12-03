import { Skeleton } from "@/components/ui/skeleton";
import { SettingsSectionSkeleton } from "@/components/shared/dashboard-skeletons";
import { cn } from "@/lib/utils";

type Props = {
	className?: string;
	/** Wider title block for list/detail pages */
	dense?: boolean;
};

export const PageContentSkeleton = ({ className, dense }: Props) => (
	<div className={cn("flex w-full flex-col gap-6", className)} aria-busy aria-label="Loading">
		<div className="flex flex-col gap-2">
			<Skeleton className={cn("h-8", dense ? "w-48" : "w-56")} />
			<Skeleton className="h-4 w-full max-w-sm" />
		</div>
		<SettingsSectionSkeleton />
	</div>
);