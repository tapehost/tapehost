import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type Props = {
	rows?: number;
	columns?: number;
	className?: string;
	minHeightClassName?: string;
};

export const TableBodySkeleton = ({
	rows = 6,
	columns = 4,
	className,
	minHeightClassName = "min-h-[25vh]",
}: Props) => (
	<div
		className={cn("flex w-full flex-col gap-3 py-1", minHeightClassName, className)}
		aria-busy
		aria-label="Loading"
	>
		{Array.from({ length: rows }, (_, rowIndex) => (
			<div key={rowIndex} className="flex gap-3 sm:gap-4">
				{Array.from({ length: columns }, (_, colIndex) => (
					<Skeleton
						key={colIndex}
						className={cn(
							"h-9 flex-1",
							colIndex === 0 && "max-w-[12rem] sm:max-w-[14rem]",
						)}
					/>
				))}
			</div>
		))}
	</div>
);