import { DashboardShellSkeleton } from "@/components/shared/dashboard-shell-skeleton";
import { PageContentSkeleton } from "@/components/shared/page-content-skeleton";

type Props = {
	/** @deprecated Labels removed in favor of skeletons; ignored. */
	label?: string;
	minHeight?: string;
	variant?: "dashboard" | "content";
};

/** @deprecated Prefer `DashboardShellSkeleton` or `PageContentSkeleton` directly. */
export const RouteLoading = ({ variant = "dashboard", minHeight }: Props) => {
	if (variant === "content") {
		return (
			<div className={minHeight ?? "min-h-[40vh] w-full p-4"}>
				<PageContentSkeleton />
			</div>
		);
	}
	return <DashboardShellSkeleton />;
};