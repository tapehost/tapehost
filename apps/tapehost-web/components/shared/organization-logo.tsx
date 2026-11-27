import { useEffect, useState } from "react";
import { cn, getFallbackAvatarInitials } from "@/lib/utils";

type Props = {
	name: string;
	logoUrl?: string | null;
	className?: string;
};

const isRenderableOrgLogoUrl = (value: string) => {
	const trimmed = value.trim();
	if (!trimmed) return false;
	if (trimmed.startsWith("data:")) return true;
	if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
		return true;
	}
	return trimmed.startsWith("/");
};

const InitialsPlaceholder = ({
	name,
	className,
}: {
	name: string;
	className?: string;
}) => (
	<span
		className={cn(
			"flex size-full items-center justify-center rounded-sm bg-muted text-[10px] font-semibold uppercase leading-none text-muted-foreground",
			className,
		)}
		aria-hidden
	>
		{getFallbackAvatarInitials(name)}
	</span>
);

export const OrganizationLogo = ({ name, logoUrl, className }: Props) => {
	const src = logoUrl?.trim() ?? "";
	const [imageFailed, setImageFailed] = useState(false);

	useEffect(() => {
		setImageFailed(false);
	}, [src]);

	const showImage = isRenderableOrgLogoUrl(src) && !imageFailed;

	if (showImage) {
		return (
			<img
				src={src}
				alt=""
				onError={() => setImageFailed(true)}
				className={cn("size-full rounded-sm object-cover", className)}
			/>
		);
	}

	return <InitialsPlaceholder name={name} className={className} />;
};