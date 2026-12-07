import { Img, interpolate } from "remotion";
import { assets } from "../ui/assets";
import { theme } from "../theme";

export const LandingPreview: React.FC<{
	scrollY?: number;
	zoom?: number;
	highlightCta?: boolean;
}> = ({ scrollY = 0, zoom = 1, highlightCta }) => (
	<div
		style={{
			width: 1100,
			height: 620,
			borderRadius: 14,
			overflow: "hidden",
			border: `1px solid ${theme.line}`,
			boxShadow: "0 32px 80px rgba(0,0,0,0.55)",
			transform: `scale(${zoom})`,
			background: theme.bg,
		}}
	>
		<div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderBottom: `1px solid ${theme.line}`, background: "rgba(255,255,255,0.03)" }}>
			<Img src={assets.logo} style={{ height: 22 }} />
			<span style={{ marginLeft: "auto", fontFamily: theme.font, fontSize: 12, color: theme.muted }}>tapehost.com</span>
		</div>
		<div style={{ height: 560, overflow: "hidden", position: "relative" }}>
			<Img
				src={assets.og}
				style={{
					width: "100%",
					height: "auto",
					transform: `translateY(${-scrollY}px)`,
				}}
			/>
			{highlightCta ? (
				<div
					style={{
						position: "absolute",
						right: 80,
						top: 24 + interpolate(scrollY, [0, 120], [0, -40]),
						padding: "10px 18px",
						borderRadius: 8,
						background: theme.btnPrimaryBg,
						color: theme.btnPrimaryFg,
						fontFamily: theme.font,
						fontWeight: 700,
						boxShadow: `0 0 0 3px ${theme.accent}`,
					}}
				>
					Get started
				</div>
			) : null}
		</div>
	</div>
);