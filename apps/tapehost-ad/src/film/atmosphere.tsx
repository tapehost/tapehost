import { AbsoluteFill } from "remotion";
import { drift, useSec, useSvgId } from "../motion-film/anim";
import { theme } from "../theme";
import { meshState } from "./mesh";

export const Atmosphere: React.FC = () => {
	const { t } = useSec();
	const s = meshState(t);
	const a = drift(t, "atm-a", 1, 0.07);
	const b = drift(t, "atm-b", 1, 0.05);
	return (
		<AbsoluteFill style={{ background: theme.bg, overflow: "hidden" }}>
			<div
				style={{
					position: "absolute",
					width: 1200,
					height: 1200,
					left: -180 + a.x * 80,
					top: -420 + a.y * 50,
					background: `radial-gradient(circle, rgba(255,255,255,${0.055 + s.warmth * 0.12}) 0%, transparent 64%)`,
				}}
			/>
			<div
				style={{
					position: "absolute",
					width: 1400,
					height: 1400,
					right: -480 + b.x * 60,
					bottom: -560,
					background: `radial-gradient(circle, rgba(47,189,174,${0.045 + s.accent * 0.16}) 0%, transparent 62%)`,
				}}
			/>
		</AbsoluteFill>
	);
};

export const Grade: React.FC = () => {
	const id = useSvgId("grain");
	return (
		<AbsoluteFill style={{ pointerEvents: "none" }}>
			<AbsoluteFill
				style={{
					background:
						"radial-gradient(ellipse at 50% 42%, transparent 36%, rgba(0,0,0,0.58) 100%)",
				}}
			/>
			<svg width="100%" height="100%" style={{ opacity: 0.22, mixBlendMode: "overlay" }}>
				<filter id={id}>
					<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" />
				</filter>
				<rect width="100%" height="100%" filter={`url(#${id})`} />
			</svg>
		</AbsoluteFill>
	);
};
