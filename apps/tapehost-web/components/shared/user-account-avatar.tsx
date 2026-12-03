import { useEffect, useState } from "react";
import {
	resolveAvatarImageSrc,
	resolveSolidAvatarBackground,
} from "@/lib/avatar-utils";
import { cn } from "@/lib/utils";

type Props = {
	image?: string | null;
	initials: string;
	alt: string;
	className?: string;
	imageClassName?: string;
	fallbackClassName?: string;
};

export const UserAccountAvatar = ({
	image,
	initials,
	alt,
	className,
	imageClassName,
	fallbackClassName,
}: Props) => {
	const src = resolveAvatarImageSrc(image);
	const solidBackground = resolveSolidAvatarBackground(image);
	const [imageFailed, setImageFailed] = useState(false);

	useEffect(() => {
		setImageFailed(false);
	}, [src]);

	if (src && !imageFailed) {
		return (
			<div
				className={cn(
					"relative shrink-0 overflow-hidden rounded-full border border-border bg-muted/30",
					className,
				)}
			>
				<img
					src={src}
					alt={alt}
					referrerPolicy="no-referrer"
					onError={() => setImageFailed(true)}
					className={cn("size-full rounded-full object-cover", imageClassName)}
				/>
			</div>
		);
	}

	if (solidBackground) {
		return (
			<div
				className={cn("shrink-0 rounded-full border border-border", className)}
				style={{ backgroundColor: solidBackground }}
				role="img"
				aria-label={alt}
			/>
		);
	}

	return (
		<div
			className={cn(
				"flex shrink-0 items-center justify-center rounded-full border border-border bg-muted text-muted-foreground",
				className,
				fallbackClassName,
			)}
			role="img"
			aria-label={alt}
		>
			{initials}
		</div>
	);
};