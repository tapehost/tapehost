import { Skeleton } from "@/components/ui/skeleton";
import { SettingsSectionSkeleton } from "./settings-section-skeleton";

export const ProjectDetailSkeleton = () => (
	<div className="flex w-full flex-col gap-6" aria-busy aria-label="Loading project">
		<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
			<Skeleton className="h-8 w-56 max-w-full" />
			<Skeleton className="h-9 w-28 rounded-md" />
		</div>
		<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{Array.from({ length: 3 }, (_, i) => (
				<Skeleton key={i} className="h-28 w-full rounded-xl" />
			))}
		</div>
		<SettingsSectionSkeleton columns={3} rows={4} />
	</div>
);