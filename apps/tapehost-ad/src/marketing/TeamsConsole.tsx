import { theme } from "../theme";

const members = [
	{ initials: "AO", name: "alex", role: "owner" },
	{ initials: "PK", name: "priya", role: "member" },
	{ initials: "JM", name: "jamie", role: "member" },
];

export const TeamsConsole: React.FC<{ reveal?: number; highlightInvite?: boolean }> = ({
	reveal = 1,
	highlightInvite,
}) => (
	<div
		style={{
			width: 820,
			borderRadius: 16,
			border: "1px solid rgba(255,255,255,0.12)",
			background: "linear-gradient(165deg, rgba(12,14,20,0.98), rgba(7,8,12,0.92))",
			boxShadow: "0 24px 60px rgba(0,0,0,0.45)",
			overflow: "hidden",
			fontFamily: theme.font,
			color: theme.fg,
			opacity: 0.2 + reveal * 0.8,
		}}
	>
		<div style={{ padding: "12px 16px", borderBottom: `1px solid ${theme.line}`, fontSize: 11, color: theme.muted, textTransform: "uppercase", letterSpacing: "0.04em" }}>Organization</div>
		<div style={{ padding: "12px 16px", display: "flex", gap: 8, borderBottom: `1px solid ${theme.line}` }}>
			{["tapehost-labs", "acme-deweb"].map((org, i) => (
				<span
					key={org}
					style={{
						padding: "4px 10px",
						borderRadius: 999,
						fontSize: 11,
						border: i === 0 ? "1px solid rgba(47,189,174,0.45)" : `1px solid ${theme.line}`,
						background: i === 0 ? "rgba(47,189,174,0.1)" : "transparent",
					}}
				>
					{org}
				</span>
			))}
		</div>
		<div style={{ padding: 16 }}>
			{members.map((m, i) => (
				<div key={m.initials} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10, opacity: reveal > i * 0.2 ? 1 : 0.35 }}>
					<span style={{ width: 36, height: 36, borderRadius: 8, background: "rgba(255,255,255,0.08)", display: "grid", placeItems: "center", fontWeight: 700 }}>{m.initials}</span>
					<div style={{ flex: 1 }}>
						<div style={{ fontWeight: 600 }}>{m.name}</div>
						<div style={{ fontSize: 12, color: theme.muted }}>{m.name}@company.io</div>
					</div>
					<span style={{ fontSize: 11, color: theme.muted }}>{m.role}</span>
				</div>
			))}
			<div
				style={{
					marginTop: 12,
					padding: 12,
					borderRadius: 10,
					border: highlightInvite ? `2px solid ${theme.accent}` : `1px solid ${theme.line}`,
					display: "flex",
					gap: 12,
					alignItems: "center",
				}}
			>
				<span>✉</span>
				<div>
					<strong>sam@studio.dev</strong>
					<div style={{ fontSize: 12, color: theme.muted }}>Pending invite · member</div>
				</div>
			</div>
		</div>
	</div>
);