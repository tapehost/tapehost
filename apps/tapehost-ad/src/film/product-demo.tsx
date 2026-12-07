import type { ReactNode } from "react";
import { Img } from "remotion";
import { cue, wordAt } from "../clock";
import { ease, hit, lerp, prS } from "../motion-film/anim";
import { assets } from "../ui/assets";
import { type CursorKeyframe, cursorAt } from "../ui/cursor-path";
import { ProductCursor } from "../ui/ProductCursor";
import { TapehostMark } from "../ui/TapehostMark";
import { theme } from "../theme";
import { NftSite } from "./nft-site";

const DASH_W = 1540;
const DASH_H = 860;
const LOGIN_W = DASH_W;
const LOGIN_H = DASH_H;
const SIDEBAR = 252;
const HEADER = 64;
const CHROME = 48;

const ui = {
	bg: "#000000",
	fg: "#fafafa",
	muted: "#a1a1aa",
	card: "#111113",
	sidebar: "#18181b",
	line: "#27272a",
	accent: "#27272a",
	amber: "#f59e0b",
	emerald: "#10b981",
	destructive: "#ef4444",
};

function shellBox(open: number) {
	const w = lerp(LOGIN_W, DASH_W, open);
	const h = lerp(LOGIN_H, DASH_H, open);
	return { w, h, left: (1920 - w) / 2, top: (1080 - h) / 2 };
}

function Ico({ size = 16, children }: { size?: number; children: ReactNode }) {
	return (
		<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
			{children}
		</svg>
	);
}

function NavIcon({ name }: { name: string }) {
	if (name === "Home") {
		return (
			<Ico>
				<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
				<path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
			</Ico>
		);
	}
	if (name === "Projects") {
		return (
			<Ico>
				<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
			</Ico>
		);
	}
	if (name === "Studio") {
		return (
			<Ico>
				<path d="M12 8V4H8" />
				<rect width="16" height="12" x="4" y="8" rx="2" />
				<path d="M2 14h2" />
				<path d="M20 14h2" />
				<path d="M15 13v2" />
				<path d="M9 13v2" />
			</Ico>
		);
	}
	if (name === "Tape browser") {
		return (
			<Ico>
				<circle cx="12" cy="12" r="10" />
				<path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
				<path d="M2 12h20" />
			</Ico>
		);
	}
	return (
		<Ico>
			<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
		</Ico>
	);
}

function GoogleMark() {
	return (
		<svg width={18} height={18} viewBox="0 0 24 24" aria-hidden>
			<path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
			<path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
			<path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
			<path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
		</svg>
	);
}

function Switch({ on, press }: { on: number; press: number }) {
	return (
		<div style={{ width: 44, height: 24, borderRadius: 99, background: on > 0.5 ? ui.fg : "#3f3f46", position: "relative", flexShrink: 0, transform: `scale(${1 - press * 0.06})` }}>
			<div style={{ position: "absolute", top: 2, left: lerp(2, 22, on), width: 20, height: 20, borderRadius: 99, background: on > 0.5 ? "#18181b" : "#fafafa" }} />
		</div>
	);
}

function Badge({ children, tone = "outline" }: { children: ReactNode; tone?: "outline" | "secondary" }) {
	return (
		<span
			style={{
				display: "inline-flex",
				alignItems: "center",
				borderRadius: 8,
				padding: "2px 8px",
				fontSize: 13,
				fontWeight: 600,
				border: tone === "outline" ? `1px solid ${ui.line}` : "1px solid transparent",
				background: tone === "secondary" ? ui.accent : "transparent",
				color: ui.fg,
			}}
		>
			{children}
		</span>
	);
}

function Btn({
	children,
	kind = "primary",
	press = 0,
}: {
	children: ReactNode;
	kind?: "primary" | "outline" | "secondary";
	press?: number;
}) {
	const primary = kind === "primary";
	const secondary = kind === "secondary";
	return (
		<div
			style={{
				height: 36,
				padding: "0 14px",
				borderRadius: 8,
				display: "inline-flex",
				alignItems: "center",
				gap: 8,
				fontSize: 15,
				fontWeight: 600,
				background: primary ? ui.fg : secondary ? ui.accent : "transparent",
				color: primary ? "#18181b" : ui.fg,
				border: kind === "outline" ? `1px solid ${ui.line}` : "1px solid transparent",
				transform: `scale(${1 - press * 0.05})`,
				whiteSpace: "nowrap",
			}}
		>
			{children}
		</div>
	);
}

type Status = "building" | "ready";

function StatusBits({ status, pulse }: { status: Status; pulse: number }) {
	const building = status === "building";
	const color = building ? ui.amber : ui.emerald;
	return (
		<span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600, color: ui.fg, fontSize: 14 }}>
			<span style={{ width: 8, height: 8, borderRadius: 99, background: color, opacity: building ? 0.45 + pulse * 0.55 : 1 }} />
			{building ? "Building" : "Ready"}
		</span>
	);
}

const nav = ["Home", "Projects", "Studio", "Tape browser", "Operator"] as const;

function BrowserBar({ url }: { url: string }) {
	return (
		<div style={{ position: "absolute", top: 0, left: 0, right: 0, height: CHROME, zIndex: 4, background: "#1c1d21", borderBottom: "1px solid #0a0a0c", display: "flex", alignItems: "center", gap: 10, padding: "0 12px" }}>
			{["#ff5f57", "#febc2e", "#28c840"].map((c) => (
				<span key={c} style={{ width: 11, height: 11, borderRadius: 99, background: c }} />
			))}
			<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#8b909a" strokeWidth={2} aria-hidden>
				<path d="M15 18l-6-6 6-6" />
			</svg>
			<svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#8b909a" strokeWidth={2} aria-hidden>
				<path d="M21 12a9 9 0 1 1-2.2-5.8" />
				<path d="M21 3v6h-6" />
			</svg>
			<div style={{ flex: 1, height: 30, borderRadius: 8, background: "#111214", display: "flex", alignItems: "center", gap: 8, padding: "0 12px", minWidth: 0, color: "#e8eaed", fontSize: 14 }}>
				<svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="#9aa0a6" strokeWidth={2} aria-hidden>
					<rect x="5" y="11" width="14" height="10" rx="2" />
					<path d="M8 11V8a4 4 0 0 1 8 0v3" />
				</svg>
				<span style={{ color: "#9aa0a6" }}>https://</span>
				<span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{url}</span>
			</div>
		</div>
	);
}

export const ProductDemo: React.FC<{ t: number }> = ({ t }) => {
	const signInStart = cue["sign-in-deploy"][0];
	const open = prS(t, wordAt(2, 15) - 0.02, 0.6, ease.inOutCubic);
	const box = shellBox(open);
	const dash = shellBox(1);
	const googlePress = hit(t, wordAt(2, 12), 0.14, 0.03);
	const deployPress = hit(t, wordAt(2, 24), 0.14, 0.03);
	const fund = prS(t, wordAt(2, 19) - 0.05, wordAt(2, 22) - wordAt(2, 19) + 0.2, ease.inOutCubic);
	const funded = fund > 0.92;
	const building = prS(t, wordAt(2, 24) + 0.15, 0.35);
	const ready = prS(t, wordAt(3, 6) - 0.05, 0.35, ease.outCubic);
	const status: Status = ready > 0.55 ? "ready" : "building";
	const pulse = 0.5 + 0.5 * Math.sin(t * 7);
	const browser = prS(t, wordAt(3, 14) - 0.08, 0.55, ease.inOutCubic);
	const github = prS(t, cue["github-auto"][0], 0.45, ease.outCubic);
	const cli = prS(t, cue.cli[0], 0.5, ease.inOutCubic);
	const team = prS(t, cue.team[0], 0.45, ease.inOutCubic);
	const studio = prS(t, cue["ai-studio"][0], 0.45, ease.inOutCubic);
	const auto = prS(t, wordAt(4, 23) - 0.05, 0.35, ease.outCubic);
	const switchPress = hit(t, wordAt(4, 23), 0.12, 0.03);
	const openPress = hit(t, wordAt(3, 14), 0.12, 0.03);
	const invite = prS(t, wordAt(6, 7) - 0.04, 0.4, ease.outExpo);
	const invitePress = hit(t, wordAt(6, 6), 0.12, 0.03);
	const publish = prS(t, wordAt(7, 13) - 0.04, 0.35, ease.outCubic);
	const publishPress = hit(t, wordAt(7, 13), 0.12, 0.03);
	const prompt = "An NFT gallery. Featured piece, collection grid, and a drop page.";
	const typed = prompt.slice(0, Math.max(0, Math.floor((t - (cue["ai-studio"][0] + 0.25)) * 26)));
	const sent = prS(t, wordAt(7, 11) - 0.15, 0.35);
	const page = prS(t, wordAt(7, 11) - 0.05, 1.4, ease.outCubic);
	const showDash = open;
	const formReady = prS(t, signInStart + 0.08, 1.25, ease.outCubic);
	const formShow = formReady < 0.72 ? 0 : (formReady - 0.72) / 0.28;
	const veil = Math.max(
		...[wordAt(2, 15), cue["mainnet-live"][0], wordAt(3, 14), cue["github-auto"][0], cue.cli[0], cue.team[0], cue["ai-studio"][0]].map((at) => {
			const age = t - at;
			if (age < 0 || age > 1.15) return 0;
			const p = age / 1.15;
			return p < 0.62 ? 1 : 1 - (p - 0.62) / 0.38;
		}),
	);
	const activeNav = t >= cue["ai-studio"][0] ? "Studio" : t >= cue.team[0] ? "Home" : "Projects";
	const tab: "configuration" | "deployments" = t >= cue["mainnet-live"][0] && t < cue["github-auto"][0] ? "deployments" : "configuration";

	const mainShift = (id: "config" | "deployments" | "browser" | "github" | "team" | "studio") => {
		if (id === "config") return (1 - prS(t, cue["mainnet-live"][0], 0.35)) * (1 - github) * (1 - cli);
		if (id === "deployments") return prS(t, cue["mainnet-live"][0], 0.4, ease.outCubic) * (1 - browser) * (1 - github);
		if (id === "browser") return browser * (1 - github);
		if (id === "github") return github * (1 - cli);
		if (id === "team") return team * (1 - studio);
		return studio;
	};

	const point = (xInMain: number, yFromHeader: number) => ({
		x: dash.left + SIDEBAR + xInMain,
		y: dash.top + CHROME + yFromHeader,
	});
	const google = { x: 960, y: 678 };
	const operator = point(420, HEADER + 26);
	const deploy = point(730, HEADER + 372);
	const openBtn = point(1160, HEADER + 214);
	const toggle = point(560, HEADER + 196);
	const commitWatch = point(980, HEADER + 340);
	const pnpmTab = { x: dash.left + 168, y: dash.top + CHROME + 92 };
	const inviteBtn = point(1204, HEADER + 48);
	const publishBtn = point(1148, HEADER + 28);

	const keys: CursorKeyframe[] = [
		{ at: signInStart, x: 820, y: 520 },
		{ at: wordAt(2, 12), x: google.x, y: google.y, click: true },
		{ at: wordAt(2, 19), x: operator.x, y: operator.y },
		{ at: wordAt(2, 24), x: deploy.x, y: deploy.y, click: true },
		{ at: wordAt(3, 2), x: point(240, HEADER + 150).x, y: point(240, HEADER + 150).y },
		{ at: wordAt(3, 14), x: openBtn.x, y: openBtn.y, click: true },
		{ at: cue["github-auto"][0] + 0.35, x: point(200, HEADER + 220).x, y: point(200, HEADER + 220).y },
		{ at: wordAt(4, 23), x: toggle.x, y: toggle.y, click: true },
		{ at: wordAt(4, 29), x: commitWatch.x, y: commitWatch.y },
		{ at: cue.cli[0] + 0.25, x: pnpmTab.x - 70, y: pnpmTab.y },
		{ at: wordAt(5, 12), x: pnpmTab.x, y: pnpmTab.y, click: true },
		{ at: wordAt(6, 6), x: inviteBtn.x, y: inviteBtn.y, click: true },
		{ at: wordAt(7, 13), x: publishBtn.x, y: publishBtn.y, click: true },
	];
	const cursor = cursorAt(keys, t);
	const url =
		studio > 0.55
			? "tapehost.com/studio/vite-storefront"
			: team > 0.55
				? "tapehost.com/settings/members"
				: cli > 0.55
					? "tapehost.com"
					: github > 0.55
						? "github.com/tapehost/vite-storefront/commits/main"
						: browser > 0.55
							? "browser.tapehost.com/mallow"
							: open < 0.45
								? "tapehost.com/login"
								: tab === "deployments"
									? "tapehost.com/projects/vite-storefront/deployments"
									: "tapehost.com/projects/vite-storefront";

	const commits = [
		{ message: "Update hero", sha: "c91b20e", at: wordAt(4, 18), status: "ready" as const },
		{ message: "Update catalog", sha: "4aa18ef", at: wordAt(4, 23), status: "ready" as const },
		{ message: "Update index", sha: "8f2a1c4", at: wordAt(4, 29) - 0.7, status: "building" as const },
	];

	return (
		<div style={{ position: "absolute", inset: 0 }}>
			<div
				style={{
					position: "absolute",
					left: box.left,
					top: box.top,
					width: box.w,
					height: box.h,
					borderRadius: 16,
					overflow: "hidden",
					background: ui.bg,
					border: `1px solid ${ui.line}`,
					boxShadow: "0 40px 120px rgba(0,0,0,0.55)",
					fontFamily: theme.font,
					color: ui.fg,
				}}
			>
				<BrowserBar url={url} />
				<div style={{ position: "absolute", top: CHROME, left: 0, right: 0, bottom: 0, opacity: 1 - showDash, background: "radial-gradient(900px 420px at 50% -10%, rgba(255,255,255,0.06), transparent 60%), #000", display: "flex", flexDirection: "column" }}>
					<header style={{ height: 72, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 28px" }}>
						<div style={{ display: "flex", alignItems: "center", gap: 10 }}>
							<TapehostMark size={26} reveal={1} />
							<span style={{ fontSize: 16, fontWeight: 650 }}>Tapehost</span>
						</div>
						<div style={{ height: 34, padding: "0 14px", borderRadius: 999, background: ui.accent, display: "flex", alignItems: "center", fontSize: 14, fontWeight: 650 }}>Sign up</div>
					</header>
					<div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 28px" }}>
					<div style={{ width: 440, borderRadius: 16, border: `1px solid ${ui.line}`, background: "rgba(17,17,19,0.96)", padding: "28px 28px 24px", boxShadow: "0 16px 40px rgba(0,0,0,0.35)", position: "relative" }}>
						<div style={{ position: "absolute", inset: 0, borderRadius: 16, background: "#111113", padding: 28, display: "flex", flexDirection: "column", gap: 14, opacity: 1 - formShow, pointerEvents: "none" }}>
							<div style={{ width: 180, height: 22, borderRadius: 8, background: "rgba(255,255,255,0.08)", alignSelf: "center" }} />
							<div style={{ width: 240, height: 12, borderRadius: 8, background: "rgba(255,255,255,0.06)", alignSelf: "center" }} />
							<div style={{ height: 44, borderRadius: 8, background: "rgba(255,255,255,0.06)" }} />
							<div style={{ height: 44, borderRadius: 8, background: "rgba(255,255,255,0.08)" }} />
							<div style={{ height: 44, borderRadius: 12, background: "rgba(255,255,255,0.05)" }} />
						</div>
						<div style={{ opacity: formShow }}>
						<div style={{ display: "flex", flexDirection: "column", gap: 8, textAlign: "center", marginBottom: 22 }}>
							<div style={{ fontSize: 28, fontWeight: 650, letterSpacing: "-0.03em" }}>Welcome back</div>
							<div style={{ fontSize: 15, color: ui.muted }}>Manage your teams and deployments.</div>
						</div>
						<div style={{ height: 44, borderRadius: 8, border: `1px solid ${ui.line}`, background: ui.bg, display: "flex", alignItems: "center", padding: "0 14px", color: "#71717a", fontSize: 16 }}>
							you@company.com
						</div>
						<div style={{ marginTop: 10 }}>
							<div style={{ height: 44, borderRadius: 8, background: ui.fg, color: "#18181b", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600, fontSize: 16 }}>
								Send sign-in code
							</div>
						</div>
						<div style={{ display: "flex", alignItems: "center", gap: 12, margin: "18px 0" }}>
							<span style={{ height: 1, flex: 1, background: ui.line }} />
							<span style={{ fontSize: 13, fontWeight: 550, color: ui.muted }}>or continue with</span>
							<span style={{ height: 1, flex: 1, background: ui.line }} />
						</div>
						<div
							style={{
								height: 44,
								borderRadius: 12,
								border: `1px solid ${ui.line}`,
								background: ui.bg,
								display: "flex",
								alignItems: "center",
								justifyContent: "center",
								gap: 10,
								fontSize: 16,
								fontWeight: 550,
								transform: `scale(${1 - googlePress * 0.04})`,
							}}
						>
							<GoogleMark />
							Continue with Google
						</div>
						<div style={{ marginTop: 18, textAlign: "center", fontSize: 14, color: ui.muted }}>
							New to Tapehost? <span style={{ color: ui.fg, fontWeight: 600 }}>YES!</span>
						</div>
						</div>
					</div>
					</div>
					<footer style={{ height: 48, display: "flex", alignItems: "center", justifyContent: "center", gap: 18, fontSize: 13, color: ui.muted }}>
						<span>tapehost.cloud</span>
						<span>Terms</span>
						<span>Privacy</span>
					</footer>
				</div>

				<div style={{ position: "absolute", top: CHROME, left: 0, right: 0, bottom: 0, opacity: showDash, display: "flex", background: ui.bg }}>
					<aside style={{ width: SIDEBAR, borderRight: `1px solid ${ui.line}`, background: ui.sidebar, display: "flex", flexDirection: "column", padding: "14px 10px" }}>
						<div style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px 16px" }}>
							<TapehostMark size={26} reveal={1} />
							<span style={{ fontSize: 16, fontWeight: 650, letterSpacing: "-0.02em" }}>Tapehost</span>
						</div>
						<div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
							{nav.map((item) => {
								const on = item === activeNav;
								return (
									<div key={item} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 8, fontSize: 15, fontWeight: on ? 600 : 500, color: on ? ui.fg : ui.muted, background: on ? ui.accent : "transparent" }}>
										<NavIcon name={item} />
										{item}
									</div>
								);
							})}
						</div>
						<div style={{ marginTop: "auto", display: "flex", alignItems: "center", gap: 10, padding: "10px 8px" }}>
							<div style={{ width: 32, height: 32, borderRadius: 8, background: ui.accent, display: "grid", placeItems: "center", fontSize: 13, fontWeight: 700 }}>Y</div>
							<div style={{ minWidth: 0 }}>
								<div style={{ fontSize: 14, fontWeight: 600 }}>you</div>
								<div style={{ fontSize: 12, color: ui.muted }}>you@tapehost.com</div>
							</div>
						</div>
					</aside>
					<div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", background: ui.bg }}>
						<header style={{ height: HEADER, display: "flex", alignItems: "center", gap: 10, padding: "0 16px", borderBottom: `1px solid ${ui.line}` }}>
							<Ico size={18}>
								<rect width="18" height="18" x="3" y="3" rx="2" />
								<path d="M9 3v18" />
							</Ico>
							<span style={{ width: 1, height: 16, background: ui.line }} />
							<span style={{ fontSize: 15, color: ui.muted }}>{activeNav}</span>
							{activeNav === "Projects" ? (
								<>
									<span style={{ color: ui.muted }}>/</span>
									<span style={{ fontSize: 15, fontWeight: 600 }}>vite-storefront</span>
								</>
							) : null}
						</header>
						<div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
							{veil > 0.03 ? (
								<div style={{ position: "absolute", inset: 0, zIndex: 5, background: ui.bg, padding: 24, display: "flex", flexDirection: "column", gap: 14, opacity: veil }}>
									<div style={{ width: 180, height: 18, borderRadius: 8, background: "rgba(255,255,255,0.08)" }} />
									<div style={{ width: "100%", height: 72, borderRadius: 12, background: "rgba(255,255,255,0.05)" }} />
									<div style={{ width: "100%", height: 120, borderRadius: 12, background: "rgba(255,255,255,0.04)" }} />
									<div style={{ width: "72%", height: 16, borderRadius: 8, background: "rgba(255,255,255,0.06)" }} />
								</div>
							) : null}
							<Pane on={mainShift("config") * (1 - team) * (1 - studio)}>
								<div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
									<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "8px 16px", borderBottom: `1px solid rgba(239,68,68,0.35)`, background: "rgba(239,68,68,0.1)", opacity: 1 - fund, maxHeight: lerp(52, 0, fund), overflow: "hidden" }}>
										<div style={{ fontSize: 14, color: "#fecaca" }}>
											Low OKB balance (0.00 OKB). Fund your publishing wallet on X Layer before deploying.
										</div>
										<div style={{ display: "flex", gap: 8 }}>
											<Btn kind="outline">Refresh</Btn>
											<Btn kind="secondary">Fund wallet</Btn>
										</div>
									</div>
									<div style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
										<ProjectHead />
										<Tabs active={tab} />
										<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
											<AutoDeployCard auto={0} press={0} dim />
											<Card>
												<div style={{ fontSize: 18, fontWeight: 650 }}>Build configuration</div>
												<div style={{ marginTop: 4, fontFamily: theme.mono, fontSize: 13, color: ui.muted }}>tapehost/vite-storefront</div>
												<Field label="Production branch" value="main" />
												<Field label="Root directory" value="./" hint="Relative path to your app within the repo." />
												<div style={{ marginTop: 8 }}>
													<Btn press={deployPress}>
														<Ico size={16}>
															<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
															<path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
															<path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
															<path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
														</Ico>
														Deploy
													</Btn>
												</div>
											</Card>
										</div>
									</div>
								</div>
							</Pane>
							<Pane on={mainShift("deployments")}>
								<div style={{ padding: "18px 20px" }}>
									<ProjectHead commit={building > 0.2 ? "8f2a1c4" : undefined} message={building > 0.2 ? "Update index" : undefined} />
									<div style={{ height: 12 }} />
									<Tabs active="deployments" />
									<div style={{ marginTop: 16, fontSize: 20, fontWeight: 650 }}>Deployments</div>
									{building < 0.08 ? (
										<div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, paddingTop: 48, color: ui.muted }}>
											<Ico size={28}>
												<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
												<path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
											</Ico>
											<span style={{ fontSize: 16 }}>No deployments found</span>
										</div>
									) : (
										<div style={{ marginTop: 12, borderRadius: 12, border: `1px solid ${ui.line}`, background: "rgba(0,0,0,0.8)", padding: "16px 18px", opacity: building }}>
											<div style={{ display: "flex", alignItems: "flex-start", gap: 16 }}>
												<div style={{ flex: 1, minWidth: 0 }}>
													<div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: 14, color: ui.muted }}>
														<StatusBits status={status} pulse={pulse} />
														<span>·</span>
														<span>just now</span>
														<span>·</span>
														<Badge>GitHub</Badge>
														<span>·</span>
														<Badge tone="secondary">Mainnet</Badge>
													</div>
													<div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
														<Ico size={16}>
															<circle cx="12" cy="12" r="3" />
															<path d="M3 12h6" />
															<path d="M15 12h6" />
														</Ico>
														<span style={{ fontFamily: theme.mono, fontWeight: 650 }}>8f2a1c4</span>
														<span>Update index</span>
													</div>
												</div>
												<div style={{ display: "flex", gap: 8 }}>
													<Btn kind="outline">Logs</Btn>
													<div style={{ opacity: ready }}>
														<Btn kind="outline" press={openPress}>
															<Ico size={15}>
																<circle cx="12" cy="12" r="10" />
																<path d="M2 12h20" />
															</Ico>
															Open site
														</Btn>
													</div>
												</div>
											</div>
										</div>
									)}
								</div>
							</Pane>
							<Pane on={mainShift("browser")}>
								<NftSite ready={prS(t, wordAt(3, 14) + 0.35, 0.7, ease.outCubic)} />
							</Pane>
							<Pane on={mainShift("github")}>
								<div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
									<div style={{ padding: "16px 20px 0" }}>
										<ProjectHead />
										<div style={{ height: 12 }} />
										<Tabs active="configuration" />
									</div>
									<div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "0.86fr 1.14fr", gap: 16, padding: 16 }}>
										<AutoDeployCard auto={auto} press={switchPress} />
										<GithubCommits t={t} commits={commits} pulse={pulse} />
									</div>
								</div>
							</Pane>
							<Pane on={mainShift("team")}>
								<div style={{ padding: "18px 20px" }}>
									<div style={{ display: "flex", alignItems: "flex-start" }}>
										<div>
											<div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 18, fontWeight: 650 }}>
												<Ico size={18}>
													<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
													<circle cx="9" cy="7" r="4" />
													<path d="M22 21v-2a4 4 0 0 0-3-3.87" />
													<path d="M16 3.13a4 4 0 0 1 0 7.75" />
												</Ico>
												Members
											</div>
											<div style={{ marginTop: 4, fontSize: 14, color: ui.muted }}>People in this organization. Actions depend on your role.</div>
										</div>
										<div style={{ marginLeft: "auto" }}>
											<Btn press={invitePress}>Invite</Btn>
										</div>
									</div>
									<div style={{ marginTop: 16, borderRadius: 12, border: `1px solid ${ui.line}`, overflow: "hidden" }}>
										<div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.6fr 0.8fr", padding: "10px 16px", borderBottom: `1px solid ${ui.line}`, fontSize: 13, color: ui.muted }}>
											<span>Email</span>
											<span style={{ textAlign: "center" }}>Role</span>
											<span style={{ textAlign: "center" }}>Created At</span>
										</div>
										<MemberRow email="you@tapehost.com" you role="owner" created="Dec 1, 2026" />
										<div style={{ opacity: Math.max(invitePress, invite), transform: `translateY(${(1 - invite) * 10}px)` }}>
											<MemberRow email="sam@studio.dev" role="member" created={invite > 0.55 ? "just now" : "invited"} />
										</div>
									</div>
								</div>
							</Pane>
							<Pane on={mainShift("studio")}>
								<div style={{ height: "100%", display: "flex", flexDirection: "column", background: ui.bg }}>
									<div style={{ height: 48, display: "flex", alignItems: "center", gap: 8, padding: "0 14px", borderBottom: `1px solid ${ui.line}` }}>
										<Ico size={16}>
											<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
										</Ico>
										<span style={{ fontSize: 15, fontWeight: 600 }}>vite-storefront</span>
										<div style={{ marginLeft: "auto", opacity: sent }}>
											<Btn kind="secondary" press={publishPress}>
												<Ico size={14}>
													<path d="M12 13v8" />
													<path d="m4 14 8-8 8 8" />
													<path d="M4 4h16" />
												</Ico>
												{publish > 0.55 ? "Publishing…" : "Publish"}
											</Btn>
										</div>
									</div>
									{sent < 0.45 ? (
										<div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 24 }}>
											<div style={{ width: 56, height: 56, borderRadius: 99, background: "radial-gradient(circle at 40% 35%, #7dffe8, #127a6c 55%, #06221e)", marginBottom: 16 }} />
											<div style={{ fontSize: 28, fontWeight: 650, letterSpacing: "-0.03em" }}>What are we building?</div>
											<div style={{ marginTop: 6, fontSize: 15, color: ui.muted }}>Describe a site or feature and watch it come to life.</div>
											<div style={{ marginTop: 22, width: 640, borderRadius: 16, border: `1px solid ${ui.line}`, background: ui.card, padding: "14px 14px 12px" }}>
												<div style={{ minHeight: 28, fontSize: 16, lineHeight: 1.45 }}>
													{typed || <span style={{ color: "#71717a" }}>An NFT gallery with a featured piece…</span>}
													<span style={{ opacity: typed.length < prompt.length && Math.floor(t * 3) % 2 === 0 ? 1 : 0 }}>▍</span>
												</div>
											</div>
										</div>
									) : (
										<div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: "1fr 1fr" }}>
											<div style={{ borderRight: `1px solid ${ui.line}`, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
												<div style={{ alignSelf: "flex-end", maxWidth: "90%", borderRadius: 12, border: `1px solid ${ui.line}`, padding: "10px 12px", fontSize: 15, lineHeight: 1.4 }}>{prompt}</div>
												<div style={{ fontSize: 15, color: ui.muted, opacity: page }}>Applied layout and styles. Preview is ready.</div>
												<div style={{ marginTop: "auto", borderRadius: 16, border: `1px solid ${ui.line}`, background: ui.card, padding: "12px 14px", color: "#71717a", fontSize: 15 }}>
													Ask for changes or describe the next section…
												</div>
											</div>
											<div style={{ minHeight: 0, background: "#0b0a0e" }}>
												<NftSite ready={page} />
											</div>
										</div>
									)}
								</div>
							</Pane>
						</div>
					</div>
				</div>
				<div style={{ position: "absolute", top: CHROME, left: 0, right: 0, bottom: 0, opacity: cli * (1 - team), background: "#000", pointerEvents: "none" }}>
					<div style={{ display: "flex", alignItems: "center", gap: 8, padding: "14px 16px", borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
						{["#ff5f57", "#febc2e", "#28c840"].map((c) => (
							<span key={c} style={{ width: 11, height: 11, borderRadius: 99, background: c }} />
						))}
						<span style={{ marginLeft: 6, color: ui.muted, fontSize: 14 }}>tapehost</span>
					</div>
					<div style={{ display: "flex", gap: 8, padding: "10px 14px", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
						{(
							[
								["curl", assets.cliBash],
								["pnpm", assets.cliPnpm],
							] as const
						).map(([tabName, icon]) => {
							const on = tabName === "pnpm" ? t >= wordAt(5, 12) : t < wordAt(5, 12);
							return (
								<div key={tabName} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", borderRadius: 8, border: on ? "1px solid rgba(255,255,255,0.16)" : "1px solid transparent", background: on ? "rgba(255,255,255,0.07)" : "transparent", fontSize: 16 }}>
									<Img src={icon} style={{ width: 18, height: 18 }} />
									{tabName}
								</div>
							);
						})}
					</div>
					<div style={{ padding: "20px 24px", fontFamily: theme.mono, fontSize: 24, lineHeight: 1.5 }}>
						<TermLine t={t} at={wordAt(5, 4)} cmd="tapehost login" out="signed in" />
						<TermLine t={t} at={wordAt(5, 12)} cmd="tapehost projects" out="vite-storefront" />
						<TermLine t={t} at={wordAt(5, 19)} cmd="tapehost deployments" out="mainnet   live" />
					</div>
				</div>
			</div>
			<ProductCursor x={cursor.x} y={cursor.y} t={t} clickAt={cursor.clickAt} />
		</div>
	);
};

function ProjectHead({ commit, message }: { commit?: string; message?: string }) {
	return (
		<div>
			<div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 22, fontWeight: 650 }}>
				<span style={{ width: 8, height: 8, borderRadius: 99, background: commit ? ui.emerald : "#71717a" }} />
				vite-storefront
			</div>
			<div style={{ marginTop: 6, fontSize: 14, color: ui.fg, fontWeight: 550 }}>tapehost/vite-storefront · main</div>
			{commit ? (
				<div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: ui.muted }}>
					<Ico size={15}>
						<circle cx="12" cy="12" r="3" />
						<path d="M3 12h6" />
						<path d="M15 12h6" />
					</Ico>
					<span style={{ fontFamily: theme.mono, fontWeight: 650, color: ui.fg }}>{commit}</span>
					<span style={{ color: ui.fg }}>{message}</span>
				</div>
			) : null}
		</div>
	);
}

function Tabs({ active }: { active: "deployments" | "configuration" }) {
	return (
		<div style={{ display: "flex", gap: 22, borderBottom: `1px solid ${ui.line}` }}>
			{(["deployments", "configuration"] as const).map((id) => {
				const on = id === active;
				return (
					<div key={id} style={{ paddingBottom: 8, fontSize: 15, fontWeight: 600, textTransform: "capitalize", color: on ? ui.fg : ui.muted, borderBottom: on ? `2px solid ${ui.fg}` : "2px solid transparent" }}>
						{id}
					</div>
				);
			})}
		</div>
	);
}

function Card({ children }: { children: ReactNode }) {
	return (
		<div style={{ borderRadius: 12, border: `1px solid ${ui.line}`, background: ui.bg, padding: "16px 16px 18px" }}>
			{children}
		</div>
	);
}

function Field({ label, value, hint }: { label: string; value: string; hint?: string }) {
	return (
		<div style={{ marginTop: 12 }}>
			<div style={{ fontSize: 14, fontWeight: 550, marginBottom: 6 }}>{label}</div>
			<div style={{ height: 40, borderRadius: 8, border: `1px solid ${ui.line}`, background: "rgba(255,255,255,0.03)", display: "flex", alignItems: "center", padding: "0 12px", fontSize: 15, fontFamily: label === "Root directory" ? theme.mono : theme.font }}>
				{value}
			</div>
			{hint ? <div style={{ marginTop: 6, fontSize: 13, color: ui.muted }}>{hint}</div> : null}
		</div>
	);
}

function AutoDeployCard({ auto, press, dim }: { auto: number; press: number; dim?: boolean }) {
	const on = !dim && auto > 0.5;
	return (
		<Card>
			<div style={{ fontSize: 18, fontWeight: 650 }}>Deployment</div>
			<div style={{ marginTop: 6, fontSize: 14, color: ui.muted, lineHeight: 1.4 }}>
				Automatically build and publish when you push to the production branch.
			</div>
			<div style={{ marginTop: 14, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, borderRadius: 10, border: `1px solid ${ui.line}`, background: "rgba(255,255,255,0.03)", padding: "12px 14px" }}>
				<div>
					<div style={{ fontSize: 15, fontWeight: 600 }}>Auto deploy</div>
					<div style={{ marginTop: 3, fontSize: 13, color: ui.muted }}>{on ? "Git pushes on the production branch trigger a deployment." : "Deployments run only when you deploy manually."}</div>
				</div>
				<Switch on={dim ? 0 : auto} press={press} />
			</div>
			<div style={{ marginTop: 12, display: "flex", gap: 10, opacity: on || !dim ? lerp(0.45, 1, dim ? 0 : auto) : 0.45 }}>
				<NetworkCard title="Testnet" subtitle="X Layer testnet · chain 1952" enabled={false} />
				<NetworkCard title="Mainnet" subtitle="X Layer mainnet · chain 196" enabled={on} />
			</div>
		</Card>
	);
}

function NetworkCard({ title, subtitle, enabled }: { title: string; subtitle: string; enabled: boolean }) {
	return (
		<div style={{ flex: 1, borderRadius: 10, border: `1px solid ${enabled ? "rgba(250,250,250,0.45)" : ui.line}`, background: enabled ? "rgba(250,250,250,0.04)" : "rgba(255,255,255,0.02)", padding: 12 }}>
			<div style={{ fontSize: 15, fontWeight: 600 }}>{title}</div>
			<div style={{ marginTop: 4, fontSize: 12, color: ui.muted }}>{subtitle}</div>
			<div style={{ marginTop: 10, paddingTop: 8, borderTop: `1px solid ${ui.line}`, display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13, color: ui.muted }}>
				<span>{enabled ? "On" : "Off"}</span>
				<Switch on={enabled ? 1 : 0} press={0} />
			</div>
		</div>
	);
}

function GithubCommits({
	t,
	commits,
	pulse,
}: {
	t: number;
	commits: { message: string; sha: string; at: number; status: Status }[];
	pulse: number;
}) {
	const rows = [...commits].reverse();
	return (
		<div style={{ borderRadius: 12, border: "1px solid #30363d", background: "#0d1117", overflow: "hidden", display: "flex", flexDirection: "column" }}>
			<div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", background: "#010409", borderBottom: "1px solid #30363d" }}>
				<div style={{ width: 22, height: 22, borderRadius: 99, background: "#fff", display: "grid", placeItems: "center" }}>
					<Img src={assets.github} style={{ width: 14, height: 14 }} />
				</div>
				<span style={{ fontSize: 15, fontWeight: 600, color: "#e6edf3" }}>tapehost</span>
				<span style={{ color: "#8b949e" }}>/</span>
				<span style={{ fontSize: 15, fontWeight: 650, color: "#e6edf3" }}>vite-storefront</span>
				<span style={{ marginLeft: "auto", fontSize: 13, color: "#e6edf3", border: "1px solid #30363d", background: "#21262d", borderRadius: 6, padding: "4px 8px" }}>main</span>
			</div>
			<div style={{ padding: "10px 14px", borderBottom: "1px solid #30363d", fontSize: 14, fontWeight: 650, color: "#e6edf3" }}>Commits on Dec 7, 2026</div>
			<div>
				{rows.map((row) => (
					<GhCommit key={row.sha} message={row.message} sha={row.sha} status={row.status} enter={prS(t, row.at - 0.08, 0.32, ease.outCubic)} pulse={pulse} />
				))}
			</div>
		</div>
	);
}

function GhCommit({
	message,
	sha,
	status,
	enter,
	pulse,
}: {
	message: string;
	sha: string;
	status: Status;
	enter: number;
	pulse: number;
}) {
	if (enter < 0.02) return null;
	const pending = status === "building";
	const color = pending ? "#d29922" : "#3fb950";
	return (
		<div style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "12px 14px", borderTop: "1px solid #30363d", opacity: enter, transform: `translateY(${(1 - enter) * -22}px)`, background: "#0d1117" }}>
			<div style={{ width: 28, height: 28, borderRadius: 99, background: "#21262d", color: "#e6edf3", display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>Y</div>
			<div style={{ flex: 1, minWidth: 0 }}>
				<div style={{ fontSize: 16, fontWeight: 650, color: "#4493f8" }}>{message}</div>
				<div style={{ marginTop: 3, fontSize: 13, color: "#8b949e" }}>
					<span style={{ color: "#c9d1d9", fontWeight: 650 }}>you</span> committed just now
				</div>
			</div>
			<div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
				<span style={{ display: "inline-flex", alignItems: "center", gap: 6, color, fontSize: 13, fontWeight: 650 }}>
					<span style={{ width: 10, height: 10, borderRadius: 99, background: color, opacity: pending ? 0.45 + pulse * 0.55 : 1, boxShadow: pending ? `0 0 0 3px rgba(210,153,34,0.25)` : undefined }} />
					{pending ? "Deploying" : "Success"}
				</span>
				<span style={{ fontFamily: theme.mono, fontSize: 13, color: "#e6edf3", background: "#21262d", border: "1px solid #30363d", borderRadius: 6, padding: "4px 8px" }}>{sha.slice(0, 7)}</span>
			</div>
		</div>
	);
}

function MemberRow({ email, you, role, created }: { email: string; you?: boolean; role: string; created: string }) {
	return (
		<div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.6fr 0.8fr", padding: "12px 16px", borderTop: `1px solid ${ui.line}`, fontSize: 15, alignItems: "center" }}>
			<span>
				{email}
				{you ? <span style={{ color: ui.muted }}> (You)</span> : null}
			</span>
			<span style={{ textAlign: "center", textTransform: "capitalize" }}>{role}</span>
			<span style={{ textAlign: "center", color: ui.muted }}>{created}</span>
		</div>
	);
}

function Pane({ on, children }: { on: number; children: ReactNode }) {
	if (on < 0.02) return null;
	return (
		<div style={{ position: "absolute", inset: 0, opacity: on }}>
			{children}
		</div>
	);
}

function TermLine({ t, at, cmd, out }: { t: number; at: number; cmd: string; out: string }) {
	if (t < at - 0.04) return null;
	const typed = cmd.slice(0, Math.max(0, Math.floor((t - at) * 28)));
	const done = typed.length >= cmd.length;
	return (
		<div style={{ marginBottom: 12 }}>
			<div>
				<span style={{ color: "rgba(255,255,255,0.4)" }}>$ </span>
				{typed}
				{!done ? <span style={{ opacity: Math.floor(t * 3) % 2 === 0 ? 1 : 0 }}>▍</span> : null}
			</div>
			{done ? <div style={{ color: theme.accent }}>{out}</div> : null}
		</div>
	);
}
