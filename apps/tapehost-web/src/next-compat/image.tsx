import type { CSSProperties, ImgHTMLAttributes } from "react";

type StaticImageData = { src: string; height: number; width: number };

type ImageProps = Omit<
	ImgHTMLAttributes<HTMLImageElement>,
	"src" | "width" | "height"
> & {
	src: string | StaticImageData;
	alt: string;
	width?: number;
	height?: number;
	fill?: boolean;
	priority?: boolean;
	style?: CSSProperties;
};

export default function Image({
	src,
	alt,
	width,
	height,
	fill,
	className,
	style,
	...rest
}: ImageProps) {
	const resolved = typeof src === "string" ? src : src.src;
	const imgStyle: CSSProperties = fill
		? {
				position: "absolute",
				inset: 0,
				width: "100%",
				height: "100%",
				objectFit: "cover",
				...style,
			}
		: { ...style };

	return (
		<img
			alt={alt}
			className={className}
			src={resolved}
			width={fill ? undefined : width}
			height={fill ? undefined : height}
			style={imgStyle}
			{...rest}
		/>
	);
}