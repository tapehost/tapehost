import { MarketingAmbientVideo } from "@/components/marketing/marketing-ambient-video";

type MarketingSectionBackdropProps = {
	kind: "video" | "image";
	src: string;
	/** Hero/backdrop video should start immediately when the section mounts. */
	videoAutoplay?: boolean;
};

export function MarketingSectionBackdrop({
	kind,
	src,
	videoAutoplay = false,
}: MarketingSectionBackdropProps) {
	return (
		<div className="th-backdrop" aria-hidden>
			{kind === "video" ? (
				<MarketingAmbientVideo
					src={src}
					className="th-backdrop-media"
					playWhenVisible={!videoAutoplay}
				/>
			) : (
				<img
					className="th-backdrop-media"
					src={src}
					alt=""
					loading="eager"
					decoding="async"
					fetchPriority="low"
				/>
			)}
		</div>
	);
}