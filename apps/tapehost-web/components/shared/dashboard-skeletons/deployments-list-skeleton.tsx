import { Skeleton } from "@/components/ui/skeleton";

export const DeploymentsListSkeleton = () => (
	<div
		className="flex w-full flex-col gap-3 pt-4"
		aria-busy
		aria-label="Loading deployments"
	>
		{Array.from({ length: 4 }, (_, i) => (
			<Skeleton key={i} className="h-24 w-full rounded-lg" />
		))}
	</div>
);