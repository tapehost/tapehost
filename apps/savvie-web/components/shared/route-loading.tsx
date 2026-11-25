import { Loader2 } from "lucide-react";

type Props = {
	label?: string;
	minHeight?: string;
};

export const RouteLoading = ({
	label = "Loading…",
	minHeight = "min-h-[40vh]",
}: Props) => (
	<div
		className={`flex w-full ${minHeight} items-center justify-center gap-2 text-sm text-muted-foreground`}
	>
		<Loader2 className="size-5 animate-spin" aria-hidden />
		<span>{label}</span>
	</div>
);