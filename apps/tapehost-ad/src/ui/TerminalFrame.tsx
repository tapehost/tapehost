import { theme } from "../theme";

type TerminalFrameProps = {
	lines: string[];
	cursorVisible?: boolean;
};

export const TerminalFrame: React.FC<TerminalFrameProps> = ({
	lines,
	cursorVisible = true,
}) => (
	<div
		style={{
			width: 980,
			height: 560,
			borderRadius: 14,
			border: `1px solid ${theme.line}`,
			background: "#000",
			boxShadow: "0 24px 48px rgba(0,0,0,0.75)",
			fontFamily: theme.mono,
			fontSize: 15,
			lineHeight: 1.55,
			padding: "20px 22px",
			color: theme.fg,
		}}
	>
		{lines.map((line, i) => (
			<div key={`${i}-${line.slice(0, 12)}`} style={{ color: line.startsWith("$") ? theme.accent : theme.fg }}>
				{line}
			</div>
		))}
		{cursorVisible ? (
			<span style={{ display: "inline-block", width: 8, height: 16, background: theme.accent, marginLeft: 4 }} />
		) : null}
	</div>
);