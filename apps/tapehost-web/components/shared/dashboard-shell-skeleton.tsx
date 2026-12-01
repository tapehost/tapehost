import { Skeleton } from "@/components/ui/skeleton";
import { PageContentSkeleton } from "@/components/shared/page-content-skeleton";

export const DashboardShellSkeleton = () => (
	<div
		className="flex min-h-svh w-full bg-background"
		aria-busy
		aria-label="Loading"
	>
		<aside className="hidden w-[19.5rem] shrink-0 flex-col gap-4 border-r border-border p-4 md:flex">
			<div className="flex items-center gap-2">
				<Skeleton className="size-8 rounded-md" />
				<Skeleton className="h-5 w-32" />
			</div>
			<div className="mt-2 flex flex-col gap-2">
				{Array.from({ length: 7 }, (_, i) => (
					<Skeleton
						key={i}
						className="h-9 w-full"
						style={{ opacity: 1 - i * 0.08 }}
					/>
				))}
			</div>
			<div className="mt-auto flex flex-col gap-2">
				<Skeleton className="h-9 w-full" />
				<Skeleton className="h-9 w-3/4" />
			</div>
		</aside>
		<div className="flex min-w-0 flex-1 flex-col">
			<header className="flex h-16 shrink-0 items-center gap-3 border-b border-border px-4">
				<Skeleton className="size-8 rounded-md" />
				<Skeleton className="h-4 w-36" />
				<div className="ml-auto flex gap-2">
					<Skeleton className="h-9 w-28 rounded-md" />
					<Skeleton className="size-9 rounded-full" />
				</div>
			</header>
			<div className="flex flex-1 flex-col gap-6 p-2.5 pt-6 sm:p-6">
				<PageContentSkeleton />
			</div>
		</div>
	</div>
);