import { useEffect, useRef } from "react";

type MarketingAmbientVideoProps = {
	src: string;
	className?: string;
	/** When true, only plays while in the viewport (saves bandwidth). */
	playWhenVisible?: boolean;
};

export function MarketingAmbientVideo({
	src,
	className,
	playWhenVisible = false,
}: MarketingAmbientVideoProps) {
	const videoRef = useRef<HTMLVideoElement>(null);

	useEffect(() => {
		if (!playWhenVisible) {
			return;
		}
		const element = videoRef.current;
		if (!element) {
			return;
		}
		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting) {
					void element.play();
				} else {
					element.pause();
				}
			},
			{ threshold: 0.35 },
		);
		observer.observe(element);
		return () => observer.disconnect();
	}, [playWhenVisible]);

	return (
		<video
			ref={videoRef}
			className={className}
			src={src}
			muted
			loop
			playsInline
			preload={playWhenVisible ? "none" : "metadata"}
			autoPlay={!playWhenVisible}
			aria-hidden
		/>
	);
}