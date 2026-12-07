import type { ReactNode } from "react";
import { interpolate, spring, useVideoConfig } from "remotion";
import { prS, useSec } from "../motion-film/anim";

type ZoomStageProps = {
	children: ReactNode;
	/** 0–1 progress within the scene */
	progress: number;
	fromScale?: number;
	toScale?: number;
	focusX?: number;
	focusY?: number;
};

export const ZoomStage: React.FC<ZoomStageProps> = ({
	children,
	progress,
	fromScale = 0.92,
	toScale = 1.08,
	focusX = 50,
	focusY = 45,
}) => {
	const { frame } = useSec();
	const { fps: cfgFps } = useVideoConfig();
	const intro = spring({ frame, fps: cfgFps, config: { damping: 200 } });
	const scale = interpolate(progress, [0, 0.35, 1], [fromScale, toScale, toScale], {
		extrapolateLeft: "clamp",
		extrapolateRight: "clamp",
	});
	const panY = interpolate(progress, [0, 1], [24, -12]);
	const opacity = interpolate(intro, [0, 1], [0, 1]);

	return (
		<div
			style={{
				width: "100%",
				height: "100%",
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				opacity,
				transform: `scale(${scale * intro}) translateY(${panY}px)`,
				transformOrigin: `${focusX}% ${focusY}%`,
				transition: "none",
			}}
		>
			{children}
		</div>
	);
};