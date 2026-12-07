import type { CSSProperties } from "react";
import { AbsoluteFill } from "remotion";
import { theme } from "../theme";

export const Background: React.FC<{ style?: CSSProperties }> = ({
	style,
}) => (
	<AbsoluteFill
		style={{
			background: theme.bg,
			backgroundImage: `
        radial-gradient(ellipse 80% 50% at 50% -10%, rgba(47, 189, 174, 0.12), transparent 55%),
        linear-gradient(to bottom, rgba(255,255,255,0.03), transparent 30%),
        repeating-linear-gradient(90deg, ${theme.gridLine} 0px, ${theme.gridLine} 1px, transparent 1px, transparent 64px),
        repeating-linear-gradient(0deg, ${theme.gridLine} 0px, ${theme.gridLine} 1px, transparent 1px, transparent 64px)
      `,
			...style,
		}}
	/>
);