import { interpolate } from "remotion";

const PATHS = [
	"M31.6822 29H98.8822L82.2822 94H13.8822L31.6822 29Z",
	"M160.882 29H226.118L210.082 94H145.082L160.882 29Z",
	"M82.3822 95H143.882L115.582 211H52.8822L82.3822 95Z",
] as const;

export const TapehostMark: React.FC<{
	size?: number;
	reveal?: number;
	fill?: string;
}> = ({ size = 200, reveal = 1, fill = "#f4f4f5" }) => (
	<svg width={size} height={size} viewBox="0 0 240 240" aria-hidden>
		{PATHS.map((d, i) => {
			const p = interpolate(reveal, [i * 0.2, i * 0.2 + 0.35], [0, 1], {
				extrapolateLeft: "clamp",
				extrapolateRight: "clamp",
			});
			return (
				<path
					key={d}
					d={d}
					fill={fill}
					opacity={p}
					style={{
						transform: `scale(${0.88 + p * 0.12})`,
						transformOrigin: "120px 120px",
					}}
				/>
			);
		})}
	</svg>
);