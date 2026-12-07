import type { ReactNode } from "react";
import { theme } from "../theme";

type BrowserFrameProps = {
	url: string;
	children: ReactNode;
};

export const BrowserFrame: React.FC<BrowserFrameProps> = ({ url, children }) => (
	<div
		style={{
			width: 1100,
			height: 640,
			borderRadius: 14,
			border: `1px solid ${theme.line}`,
			background: theme.card,
			boxShadow: "0 28px 70px rgba(0,0,0,0.5)",
			overflow: "hidden",
			fontFamily: theme.font,
		}}
	>
		<div
			style={{
				height: 44,
				display: "flex",
				alignItems: "center",
				gap: 8,
				padding: "0 14px",
				borderBottom: `1px solid ${theme.line}`,
				background: "rgba(255,255,255,0.03)",
			}}
		>
			{["#ff5f57", "#febc2e", "#28c840"].map((c) => (
				<div key={c} style={{ width: 10, height: 10, borderRadius: 99, background: c }} />
			))}
			<div
				style={{
					marginLeft: 12,
					flex: 1,
					fontSize: 12,
					color: theme.muted,
					background: "rgba(0,0,0,0.35)",
					borderRadius: 8,
					padding: "6px 10px",
				}}
			>
				{url}
			</div>
		</div>
		<div style={{ height: "calc(100% - 44px)", background: theme.bg }}>{children}</div>
	</div>
);