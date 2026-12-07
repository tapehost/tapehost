import { Img } from "remotion";
import { assets } from "../ui/assets";
import { theme } from "../theme";

const tabs = [
	{ id: "curl", label: "curl", icon: assets.cliBash, cmd: "curl -fsSL https://tapehost.com/cli/install.sh | sh" },
	{ id: "pnpm", label: "pnpm", icon: assets.cliPnpm, cmd: "pnpm add -g @tapehost/cli\ntapehost deploy" },
];

export const CliPanel: React.FC<{ activeTab?: "curl" | "pnpm"; typeProgress?: number }> = ({
	activeTab = "pnpm",
	typeProgress = 1,
}) => {
	const tab = tabs.find((t) => t.id === activeTab) ?? tabs[1];
	const visible = Math.floor(tab.cmd.length * typeProgress);
	return (
		<div
			style={{
				width: 880,
				borderRadius: 16,
				border: "1px solid rgba(255,255,255,0.14)",
				background: "#000",
				boxShadow: "0 24px 48px rgba(0,0,0,0.75)",
				overflow: "hidden",
				fontFamily: theme.mono,
				color: theme.fg,
			}}
		>
			<div style={{ display: "flex", alignItems: "center", gap: 6, padding: "12px 14px", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
				{["#ff5f57", "#febc2e", "#28c840"].map((c) => (
					<span key={c} style={{ width: 9, height: 9, borderRadius: 99, background: c }} />
				))}
				<em style={{ fontStyle: "normal", fontSize: 12, color: theme.muted, marginLeft: 6 }}>tapehost</em>
			</div>
			<div style={{ display: "flex", gap: 6, padding: "10px 12px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
				{tabs.map((t) => (
					<div
						key={t.id}
						style={{
							display: "flex",
							alignItems: "center",
							gap: 6,
							padding: "6px 10px",
							borderRadius: 8,
							fontSize: 12,
							border: t.id === activeTab ? "1px solid rgba(255,255,255,0.14)" : "1px solid transparent",
							background: t.id === activeTab ? "rgba(255,255,255,0.07)" : "transparent",
						}}
					>
						<Img src={t.icon} style={{ width: 18, height: 18 }} />
						{t.label}
					</div>
				))}
			</div>
			<pre style={{ margin: 0, padding: "18px 16px", fontSize: 15, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
				<span style={{ color: "rgba(255,255,255,0.4)" }}>$ </span>
				{tab.cmd.slice(0, visible)}
			</pre>
		</div>
	);
};