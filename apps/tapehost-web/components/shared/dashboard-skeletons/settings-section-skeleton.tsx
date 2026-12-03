import { Skeleton } from "@/components/ui/skeleton";
import { TableBodySkeleton } from "./table-body-skeleton";

type Props = {
	columns?: number;
	rows?: number;
};

export const SettingsSectionSkeleton = ({
	columns = 4,
	rows = 6,
}: Props) => (
	<section className="overflow-hidden rounded-xl border bg-background">
		<header className="flex flex-col gap-2 border-b border-border/60 px-4 py-4 sm:px-5">
			<div className="flex items-center gap-2">
				<Skeleton className="size-5 shrink-0 rounded-sm" />
				<Skeleton className="h-5 w-32" />
			</div>
			<Skeleton className="h-4 w-full max-w-md" />
		</header>
		<div className="px-4 py-4 sm:px-5 sm:py-5">
			<TableBodySkeleton
				columns={columns}
				rows={rows}
				minHeightClassName="min-h-[20vh]"
			/>
		</div>
	</section>
);