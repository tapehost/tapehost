import { Skeleton } from "@/components/ui/skeleton";

export const ProjectsGridSkeleton = () => (
	<div
		className="flex min-h-[60vh] w-full flex-col gap-4"
		aria-busy
		aria-label="Loading projects"
	>
		<div className="flex w-full flex-col gap-4 sm:flex-row sm:items-center">
			<Skeleton className="h-10 w-full flex-1" />
			<Skeleton className="h-10 w-full sm:w-48" />
		</div>
		<div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
			{Array.from({ length: 6 }, (_, i) => (
				<Skeleton key={i} className="h-36 w-full rounded-xl" />
			))}
		</div>
	</div>
);