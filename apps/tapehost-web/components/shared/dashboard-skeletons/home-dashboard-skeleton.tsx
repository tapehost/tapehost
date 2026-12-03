import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type Props = {
	isServerless?: boolean;
};

export const HomeDashboardSkeleton = ({ isServerless }: Props) => (
	<div className="flex flex-col gap-6" aria-busy aria-label="Loading home">
		<div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
			<Skeleton className="h-9 w-56 max-w-full" />
			<Skeleton className="h-9 w-32 rounded-md" />
		</div>
		<div
			className={cn(
				"grid grid-cols-1 gap-4 sm:grid-cols-2",
				isServerless ? "lg:grid-cols-2" : "lg:grid-cols-4",
			)}
		>
			{Array.from({ length: isServerless ? 2 : 4 }, (_, i) => (
				<Skeleton key={i} className="h-[140px] w-full rounded-xl" />
			))}
		</div>
		<Skeleton className="h-24 w-full rounded-xl" />
		<div className="overflow-hidden rounded-xl border bg-background">
			<div className="flex items-center gap-2 border-b px-5 py-4">
				<Skeleton className="size-4 rounded-sm" />
				<Skeleton className="h-4 w-40" />
			</div>
			<div className="flex flex-col gap-0 divide-y p-2">
				{Array.from({ length: 6 }, (_, i) => (
					<div key={i} className="flex items-center gap-4 px-3 py-4">
						<Skeleton className="size-2.5 shrink-0 rounded-full" />
						<div className="flex min-w-0 flex-1 flex-col gap-2">
							<Skeleton className="h-4 w-48 max-w-full" />
							<Skeleton className="h-3 w-32 max-w-full" />
						</div>
						<Skeleton className="hidden h-3 w-20 sm:block" />
					</div>
				))}
			</div>
		</div>
	</div>
);