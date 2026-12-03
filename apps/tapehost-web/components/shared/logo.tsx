import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

/** Auth shell header — legacy full wordmark, aligned with sign-up / log-in button. */
export const authHeaderLogoClassName =
	"h-6 w-auto max-w-32 sm:h-7 sm:max-w-36";

/** Smaller auth mark (e.g. invitation card titles). */
export const authLogoClassName =
	"h-6 w-auto max-w-24 object-contain sm:h-7 sm:max-w-28";

interface Props {
	className?: string;
	logoUrl?: string;
	logoLightUrl?: string;
	alt?: string;
	/** Auth shells use the pre-rebrand full wordmark assets. */
	variant?: "default" | "auth";
}

export const Logo = ({
	className = "size-14",
	logoUrl,
	logoLightUrl,
	alt = "Tapehost",
	variant = "default",
}: Props) => {
	const { resolvedTheme } = useTheme();
	const effectiveUrl =
		resolvedTheme === "light" && logoLightUrl ? logoLightUrl : logoUrl;

	const defaultUrl =
		variant === "auth"
			? resolvedTheme === "light"
				? "/logo-auth-light.png"
				: "/logo-auth.png"
			: resolvedTheme === "light"
				? "/logo-light.png"
				: "/logo.png";

	return (
		<img
			src={effectiveUrl || defaultUrl}
			alt={alt}
			className={cn(className, "object-contain rounded-sm")}
		/>
	);
};

type AuthHeaderBrandProps = {
	logoUrl?: string;
	logoLightUrl?: string;
	appName?: string | null;
};

export const AuthHeaderBrand = ({
	logoUrl,
	logoLightUrl,
	appName,
}: AuthHeaderBrandProps) => {
	const hasCustomLogo = Boolean(logoUrl || logoLightUrl);
	const label = appName?.trim() || "Tapehost";

	return (
		<Logo
			variant={hasCustomLogo ? "default" : "auth"}
			className={authHeaderLogoClassName}
			logoUrl={logoUrl}
			logoLightUrl={logoLightUrl}
			alt={label}
		/>
	);
};
