import { Skeleton } from "@/components/ui/skeleton";

export const OperatorHubSkeleton = () => (
	<div className="flex w-full max-w-3xl flex-col gap-6" aria-busy aria-label="Loading operator">
		<div className="space-y-2">
			<Skeleton className="h-8 w-36" />
			<Skeleton className="h-4 w-full max-w-md" />
		</div>
		<div className="rounded-xl border bg-card p-6">
			<div className="flex flex-col gap-4 sm:flex-row sm:items-start">
				<Skeleton className="size-36 shrink-0 rounded-lg" />
				<div className="flex flex-1 flex-col gap-3">
					<Skeleton className="h-5 w-full max-w-sm" />
					<div className="grid gap-3 sm:grid-cols-2">
						<Skeleton className="h-36 w-full rounded-lg" />
						<Skeleton className="h-36 w-full rounded-lg" />
					</div>
					<div className="flex flex-wrap gap-2">
						<Skeleton className="h-9 w-32 rounded-md" />
						<Skeleton className="h-9 w-28 rounded-md" />
					</div>
				</div>
			</div>
		</div>
	</div>
);