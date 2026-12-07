import type { ReactNode } from "react";
import { theme } from "../theme";

const navItems = ["Projects", "Deployments", "Operators", "Settings"];

type AppChromeProps = {
	title: string;
	activeNav?: string;
	children: ReactNode;
	highlightDeploy?: boolean;
};

export const AppChrome: React.FC<AppChromeProps> = ({
	title,
	activeNav = "Projects",
	children,
	highlightDeploy,
}) => (
	<div
		style={{
			width: 1280,
			height: 720,
			borderRadius: 16,
			border: `1px solid ${theme.line}`,
			background: `linear-gradient(145deg, ${theme.card} 0%, ${theme.bg} 100%)`,
			boxShadow: "0 32px 80px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.06)",
			display: "flex",
			overflow: "hidden",
			fontFamily: theme.font,
			color: theme.fg,
		}}
	>
		<aside
			style={{
				width: 220,
				borderRight: `1px solid ${theme.line}`,
				padding: "20px 14px",
				display: "flex",
				flexDirection: "column",
				gap: 8,
			}}
		>
			<div style={{ fontWeight: 700, fontSize: 18, marginBottom: 12, letterSpacing: -0.02 }}>
				Tapehost
			</div>
			{navItems.map((item) => (
				<div
					key={item}
					style={{
						padding: "8px 10px",
						borderRadius: 8,
						fontSize: 14,
						color: item === activeNav ? theme.strong : theme.muted,
						background:
							item === activeNav ? "rgba(255,255,255,0.06)" : "transparent",
					}}
				>
					{item}
				</div>
			))}
		</aside>
		<main style={{ flex: 1, display: "flex", flexDirection: "column" }}>
			<header
				style={{
					height: 56,
					borderBottom: `1px solid ${theme.line}`,
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					padding: "0 24px",
				}}
			>
				<div style={{ fontSize: 15, fontWeight: 600 }}>{title}</div>
				<button
					type="button"
					style={{
						border: "none",
						borderRadius: 8,
						padding: "8px 14px",
						fontWeight: 600,
						fontSize: 13,
						background: highlightDeploy ? theme.accent : theme.btnPrimaryBg,
						color: highlightDeploy ? theme.bg : theme.btnPrimaryFg,
						boxShadow: highlightDeploy
							? "0 0 0 3px rgba(47,189,174,0.25)"
							: undefined,
					}}
				>
					Deploy
				</button>
			</header>
			<div style={{ flex: 1, padding: 24, overflow: "hidden" }}>{children}</div>
		</main>
	</div>
);