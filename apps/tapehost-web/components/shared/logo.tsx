import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

/** Auth shell header — sized to sit on the same row as the sign-up / log-in button. */
export const authHeaderLogoClassName =
	"h-6 w-auto max-w-24 sm:h-7 sm:max-w-28";

/** Smaller auth mark (e.g. invitation card titles). */
export const authLogoClassName =
	"h-7 w-auto max-w-28 object-contain sm:h-8 sm:max-w-32";

/** Lowercase wordmark beside the auth icon (legacy full-logo lockup). */
export const authWordmarkClassName =
	"text-base font-black leading-none tracking-tight text-black dark:text-white sm:text-lg";

interface Props {
	className?: string;
	logoUrl?: string;
	logoLightUrl?: string;
	alt?: string;
}

export const Logo = ({
	className = "size-14",
	logoUrl,
	logoLightUrl,
	alt = "Tapehost",
}: Props) => {
	const { resolvedTheme } = useTheme();
	const effectiveUrl =
		resolvedTheme === "light" && logoLightUrl ? logoLightUrl : logoUrl;

	const defaultUrl =
		resolvedTheme === "light" ? "/logo-light.png" : "/logo.png";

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
	const brandName = appName?.trim() || "Tapehost";
	const logoAsT =
		!hasCustomLogo && brandName.toLowerCase() === "tapehost";
	const wordmark = logoAsT ? "apehost" : brandName.toLowerCase();

	return (
		<span className="inline-flex items-end">
			<Logo
				className={authHeaderLogoClassName}
				logoUrl={logoUrl}
				logoLightUrl={logoLightUrl}
				alt={hasCustomLogo ? "Tapehost" : ""}
			/>
			{!hasCustomLogo ? (
				<span
					className={cn(
						authWordmarkClassName,
						"-ml-3 translate-y-0.5 sm:-ml-3.5 sm:translate-y-1",
					)}
					aria-hidden="true"
				>
					{wordmark}
				</span>
			) : null}
		</span>
	);
};
