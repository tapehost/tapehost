import type { ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { ease, lerp, prS } from "../motion-film/anim";
import { theme } from "../theme";

export function Display({
	t,
	at,
	out,
	size,
	children,
	color = "#f7f7f8",
	weight = 600,
	tracking = "-0.046em",
	align = "center",
}: {
	t: number;
	at: number;
	out?: number;
	size: number;
	children: ReactNode;
	color?: string;
	weight?: number;
	tracking?: string;
	align?: "center" | "left";
}) {
	const inn = prS(t, at, 0.6, ease.outExpo);
	const exit = out === undefined ? 0 : prS(t, out, 0.38, ease.inQuint);
	const blur = (1 - inn) * 10 + exit * 8;
	return (
		<div
			style={{
				fontFamily: theme.font,
				fontWeight: weight,
				fontSize: size,
				letterSpacing: tracking,
				lineHeight: 0.96,
				color,
				textAlign: align,
				transform: `translateY(${(1 - inn) * 32 - exit * 22}px)`,
				filter: blur > 0.45 ? `blur(${blur}px)` : undefined,
				opacity: inn * (1 - exit),
			}}
		>
			{children}
		</div>
	);
}

export function Glass({
	width,
	height,
	arrive,
	children,
}: {
	width: number;
	height: number;
	arrive: number;
	children: ReactNode;
}) {
	const blur = (1 - arrive) * 10;
	return (
		<div
			style={{
				width,
				height,
				borderRadius: 28,
				overflow: "hidden",
				position: "relative",
				background: "linear-gradient(180deg, rgba(18,20,28,0.96), rgba(8,9,14,0.94))",
				border: "1px solid rgba(255,255,255,0.12)",
				boxShadow: "0 50px 140px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.16)",
				transform: `translateY(${(1 - arrive) * 42}px) scale(${lerp(0.97, 1, arrive)})`,
				filter: blur > 0.4 ? `blur(${blur}px)` : undefined,
			}}
		>
			<div
				style={{
					position: "absolute",
					left: 0,
					right: 0,
					top: 0,
					height: 1,
					background: "rgba(255,255,255,0.45)",
				}}
			/>
			{children}
		</div>
	);
}

export function Fieldnote({ live = 0, tall = false }: { live?: number; tall?: boolean }) {
	return (
		<div
			style={{
				height: "100%",
				background: "#f3efe6",
				color: "#171614",
				fontFamily: theme.font,
				position: "relative",
				overflow: "hidden",
				display: "flex",
				flexDirection: "column",
			}}
		>
			<div
				style={{
					display: "flex",
					justifyContent: "space-between",
					alignItems: "center",
					padding: "26px 32px 8px",
					fontSize: 22,
					fontWeight: 600,
					letterSpacing: "-0.03em",
				}}
			>
				<span>Fieldnote</span>
				<span
					style={{
						fontSize: 14,
						letterSpacing: "0.16em",
						textTransform: "uppercase",
						color: "rgba(23,22,20,0.42)",
						fontWeight: 500,
					}}
				>
					Sample
				</span>
			</div>
			<div
				style={{
					padding: "12px 32px 0",
					fontSize: 64,
					fontWeight: 600,
					letterSpacing: "-0.048em",
					lineHeight: 0.92,
					maxWidth: 680,
				}}
			>
				Notes from the field.
			</div>
			<div
				style={{
					margin: "22px 32px 0",
					width: 112,
					height: 3,
					background: "#1a9e92",
					transform: `scaleX(${0.35 + live * 0.65})`,
					transformOrigin: "left center",
				}}
			/>
			<div style={{ display: "flex", gap: 14, padding: "28px 32px 32px", flex: tall ? 1 : undefined, minHeight: 0 }}>
				{(
					[
						["Journal", "#e6d9c8"],
						["Catalog", "#d5e3de"],
						["Visit", "#efe2d0"],
					] as const
				).map(([label, bg]) => (
					<div
						key={label}
						style={{
							flex: 1,
							height: tall ? "100%" : 150,
							borderRadius: 18,
							background: bg,
							padding: 16,
							fontSize: 22,
							fontWeight: 600,
							letterSpacing: "-0.03em",
						}}
					>
						{label}
					</div>
				))}
			</div>
			{live > 0.2 ? (
				<div
					style={{
						position: "absolute",
						top: 28,
						right: 132,
						display: "flex",
						alignItems: "center",
						gap: 8,
						fontSize: 16,
						fontWeight: 600,
						letterSpacing: "0.08em",
						color: "#0e6f66",
						opacity: live,
					}}
				>
					<span style={{ width: 8, height: 8, borderRadius: 99, background: "#1a9e92" }} />
					LIVE
				</div>
			) : null}
		</div>
	);
}

export function Center({ children, scale = 1 }: { children: ReactNode; scale?: number }) {
	return (
		<AbsoluteFill
			style={{
				display: "flex",
				alignItems: "center",
				justifyContent: "center",
				transform: `scale(${scale})`,
			}}
		>
			{children}
		</AbsoluteFill>
	);
}
