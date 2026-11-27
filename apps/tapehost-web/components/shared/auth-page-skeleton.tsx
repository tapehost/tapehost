import { Skeleton } from "@/components/ui/skeleton";

export const AuthPageSkeleton = () => (
	<div
		className="w-full rounded-2xl border border-border/80 bg-card/95 p-6 shadow-lg ring-1 ring-foreground/5 sm:p-8"
		aria-busy
		aria-label="Loading"
	>
		<div className="flex flex-col gap-6">
			<div className="flex flex-col items-center gap-2">
				<Skeleton className="h-8 w-40" />
				<Skeleton className="h-4 w-full max-w-xs" />
			</div>
			<Skeleton className="h-11 w-full rounded-lg" />
			<Skeleton className="h-11 w-full rounded-lg" />
			<Skeleton className="mx-auto h-4 w-48" />
		</div>
	</div>
);