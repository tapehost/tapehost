import { Skeleton } from "@/components/ui/skeleton";

export const AuthPageSkeleton = () => (
	<div
		className="mx-auto flex w-full max-w-sm flex-col gap-6"
		aria-busy
		aria-label="Loading"
	>
		<div className="flex flex-col gap-2">
			<Skeleton className="mx-auto h-8 w-48 sm:mx-0" />
			<Skeleton className="mx-auto h-4 w-full max-w-xs sm:mx-0" />
		</div>
		<Skeleton className="h-4 w-full" />
		<Skeleton className="h-11 w-full rounded-md" />
		<Skeleton className="mx-auto h-4 w-56" />
	</div>
);