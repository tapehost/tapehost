import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

interface Props {
	className?: string;
	logoUrl?: string;
	logoLightUrl?: string;
}

export const Logo = ({
	className = "size-14",
	logoUrl,
	logoLightUrl,
}: Props) => {
	const { resolvedTheme } = useTheme();
	const effectiveUrl =
		resolvedTheme === "light" && logoLightUrl ? logoLightUrl : logoUrl;

	const defaultUrl =
		resolvedTheme === "light" ? "/logo-light.png" : "/logo.png";

	return (
		<img
			src={effectiveUrl || defaultUrl}
			alt="Tapehost"
			className={cn(className, "object-contain rounded-sm")}
		/>
	);
};
