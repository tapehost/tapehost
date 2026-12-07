import { theme } from "../theme";

const chatLines = [
	{ role: "user" as const, text: "Landing page for a coffee roastery—hero, menu, and contact form." },
	{ role: "ai" as const, text: "Applied layout and styles. Preview is ready." },
];

export const StudioConsole: React.FC<{ reveal?: number }> = ({ reveal = 1 }) => (
	<div
		style={{
			width: 920,
			borderRadius: 16,
			border: "1px solid rgba(255,255,255,0.12)",
			background: "linear-gradient(165deg, rgba(12,14,20,0.98), rgba(7,8,12,0.92))",
			boxShadow: "0 24px 60px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06)",
			overflow: "hidden",
			opacity: 0.2 + reveal * 0.8,
			transform: `translateY(${(1 - reveal) * 28}px) scale(${0.96 + reveal * 0.04})`,
			fontFamily: theme.font,
			color: theme.fg,
		}}
	>
		<div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: `1px solid ${theme.line}` }}>
			{[0, 1, 2].map((d) => (
				<span key={d} style={{ width: 8, height: 8, borderRadius: 99, background: "rgba(255,255,255,0.22)" }} />
			))}
			<span style={{ flex: 1, fontSize: 11, color: theme.muted, letterSpacing: "0.04em", textTransform: "uppercase" }}>AI Studio</span>
			<span style={{ fontSize: 10, fontWeight: 600, padding: "4px 8px", borderRadius: 6, border: "1px solid rgba(47,189,174,0.4)", color: theme.accent, background: "rgba(47,189,174,0.12)" }}>Publish</span>
		</div>
		<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", minHeight: 280 }}>
			<div style={{ padding: 14, borderRight: `1px solid ${theme.line}` }}>
				<div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10, fontSize: 12, color: theme.muted }}>
					<strong style={{ color: theme.fg }}>roastery-site</strong>
					<span>chat · preview</span>
				</div>
				{chatLines.map((line, i) => (
					<div
						key={line.text.slice(0, 12)}
						style={{
							marginBottom: 8,
							padding: "8px 10px",
							borderRadius: 8,
							fontSize: 12,
							lineHeight: 1.45,
							border: line.role === "user" ? `1px solid ${theme.line}` : "1px solid rgba(47,189,174,0.25)",
							background: line.role === "user" ? "rgba(255,255,255,0.03)" : "rgba(47,189,174,0.08)",
							opacity: reveal > i * 0.25 ? 1 : 0.3,
						}}
					>
						{line.text}
					</div>
				))}
			</div>
			<div style={{ padding: 14 }}>
				<div style={{ fontSize: 11, color: theme.muted, marginBottom: 8 }}>preview.tapehost.dev</div>
				<div style={{ height: 200, borderRadius: 8, background: "linear-gradient(145deg, rgba(47,189,174,0.2), rgba(255,255,255,0.04))" }} />
			</div>
		</div>
	</div>
);