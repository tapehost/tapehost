import { Skeleton } from "@/components/ui/skeleton";

export const DeploymentsTableSkeleton = () => (
	<div
		className="flex w-full flex-col gap-4"
		aria-busy
		aria-label="Loading deployments"
	>
		<div className="flex flex-wrap gap-3">
			<Skeleton className="h-10 w-full max-w-xs flex-1" />
			<Skeleton className="h-10 w-36" />
		</div>
		<div className="overflow-hidden rounded-md border">
			<div className="flex gap-4 border-b bg-muted/30 px-4 py-3">
				{Array.from({ length: 5 }, (_, i) => (
					<Skeleton key={i} className="h-4 flex-1" />
				))}
			</div>
			{Array.from({ length: 8 }, (_, row) => (
				<div
					key={row}
					className="flex gap-4 border-b border-border/60 px-4 py-3 last:border-0"
				>
					{Array.from({ length: 5 }, (_, col) => (
						<Skeleton key={col} className="h-8 flex-1" />
					))}
				</div>
			))}
		</div>
	</div>
);