import { AbsoluteFill, Img, staticFile } from "remotion";
import type { SceneCueId } from "../clock";
import { wordAt } from "../clock";
import { Center, Display, Fieldnote, Glass } from "../film/frame";
import { NftSite } from "../film/nft-site";
import { meshState } from "../film/mesh";
import { ViteMark } from "../film/vite-mark";
import { clamp, ease, hit, lerp, logLerp, prS } from "../motion-film/anim";
import { assets } from "../ui/assets";
import { TapehostMark } from "../ui/TapehostMark";
import { theme } from "../theme";

export type SceneRenderProps = {
	progress: number;
	t: number;
	sceneStart: number;
};

const center: React.CSSProperties = {
	display: "flex",
	alignItems: "center",
	justifyContent: "center",
};

function arriveAt(t: number, start: number) {
	return prS(t, start, 0.55, ease.outExpo);
}

export const HookScene: React.FC<SceneRenderProps> = ({ t }) => {
	const state = meshState(t);
	const titleOut = wordAt(0, 7) - 0.28;
	const dewebAt = wordAt(0, 22) - 0.1;
	const markAt = wordAt(0, 27) - 0.08;
	const easyAt = wordAt(0, 43) - 0.06;
	const easy = prS(t, easyAt, 0.55, ease.inOutCubic);
	const labels = state.pull * (1 - prS(t, dewebAt, 0.35, ease.inQuint));
	const columns = [
		{ x: 480, label: "Hosted", fade: 0 },
		{ x: 960, label: "Where it lives", fade: state.dim * 0.2 },
		{ x: 1440, label: "Stays online", fade: state.dim * 0.75 },
	];
	return (
		<AbsoluteFill>
			<AbsoluteFill style={center}>
				<div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
					<Display t={t} at={-0.22} out={titleOut} size={128}>
						The web
					</Display>
					<Display
						t={t}
						at={wordAt(0, 2) - 0.08}
						out={titleOut}
						size={52}
						weight={500}
						color="rgba(244,244,245,0.72)"
					>
						shouldn't depend
					</Display>
				</div>
			</AbsoluteFill>
			{columns.map((col) => (
				<div
					key={col.label}
					style={{
						position: "absolute",
						left: col.x - 160,
						top: 712,
						width: 320,
						textAlign: "center",
						opacity: labels * (1 - col.fade),
						fontFamily: theme.font,
						fontSize: 34,
						fontWeight: 600,
						letterSpacing: "-0.035em",
						color: "#f7f7f8",
					}}
				>
					{col.label}
				</div>
			))}
			<AbsoluteFill style={center}>
				<div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
					<Display t={t} at={dewebAt} out={markAt - 0.02} size={144}>
						DeWeb
					</Display>
					<Display t={t} at={wordAt(0, 25) - 0.06} out={markAt - 0.02} size={36} weight={500} color={theme.accent}>
						An alternative.
					</Display>
				</div>
			</AbsoluteFill>
			<AbsoluteFill style={{ ...center, transform: `scale(${lerp(1, 1.1, easy)})` }}>
				<div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
					<div style={{ opacity: prS(t, markAt, 0.45, ease.outCubic) * (1 - easy * 0.2) }}>
						<TapehostMark size={148} reveal={prS(t, markAt, 0.85)} />
					</div>
					<Display t={t} at={wordAt(0, 31) - 0.08} out={easyAt} size={40} weight={500} color="rgba(244,244,245,0.78)">
						Developer tools
					</Display>
					<Display t={t} at={wordAt(0, 34) - 0.08} out={easyAt} size={40} weight={500} color="rgba(244,244,245,0.78)">
						Infrastructure
					</Display>
				</div>
			</AbsoluteFill>
			<AbsoluteFill
				style={{
					background: `radial-gradient(circle at 50% 48%, rgba(255,255,255,${hit(t, easyAt, 0.22) * 0.55}), transparent 46%)`,
					pointerEvents: "none",
				}}
			/>
		</AbsoluteFill>
	);
};

export const TitleBeatScene: React.FC<SceneRenderProps> = ({ t, sceneStart }) => {
	const local = t - sceneStart;
	const settle = prS(local, 0, 0.42, ease.outExpo);
	const push = prS(t, wordAt(1, 5) - 0.12, 0.7, ease.inOutCubic);
	const scale = lerp(1.1, 1, settle) * lerp(1, 1.07, push);
	return (
		<Center scale={scale}>
			<div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
				<TapehostMark size={132} reveal={prS(local, -0.05, 0.7)} />
				<Display t={t} at={wordAt(1, 1) - 0.05} size={84} color={theme.accent}>
					Deploy.
				</Display>
			</div>
		</Center>
	);
};

function StepShell({
	index,
	title,
	hot,
	children,
}: {
	index: string;
	title: string;
	hot: number;
	children: React.ReactNode;
}) {
	return (
		<div
			style={{
				padding: "16px 18px 18px",
				borderRadius: 16,
				border: `1px solid rgba(255,255,255,${0.08 + hot * 0.1})`,
				background: `rgba(255,255,255,${0.015 + hot * 0.04})`,
				marginBottom: 12,
			}}
		>
			<div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 12 }}>
				<span style={{ fontSize: 14, letterSpacing: "0.16em", color: theme.accent, fontWeight: 600 }}>{index}</span>
				<span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em" }}>{title}</span>
			</div>
			{children}
		</div>
	);
}

export const SignInDeployScene: React.FC<SceneRenderProps> = ({ t, sceneStart, progress }) => {
	const arrive = arriveAt(t, sceneStart);
	const signed = prS(t, wordAt(2, 15) - 0.04, 0.32, ease.outCubic);
	const pressIn = hit(t, wordAt(2, 12), 0.14, 0.03);
	const fund = prS(t, wordAt(2, 19) - 0.05, wordAt(2, 22) - wordAt(2, 19) + 0.15, ease.inOutCubic);
	const funded = prS(t, wordAt(2, 22) - 0.02, 0.28);
	const deploying = prS(t, wordAt(2, 24) - 0.04, 0.28);
	const pressDeploy = hit(t, wordAt(2, 24), 0.16, 0.03);
	return (
		<Center scale={logLerp(1, 1.035, progress)}>
			<Glass width={1360} height={760} arrive={arrive}>
				<div style={{ height: "100%", display: "flex", flexDirection: "column", color: theme.fg, fontFamily: theme.font }}>
					<div
						style={{
							height: 76,
							display: "flex",
							alignItems: "center",
							gap: 14,
							padding: "0 22px",
							borderBottom: "1px solid rgba(255,255,255,0.08)",
						}}
					>
						<TapehostMark size={34} reveal={1} />
						<span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em" }}>vite-storefront</span>
						<span
							style={{
								marginLeft: "auto",
								fontSize: 16,
								letterSpacing: "0.12em",
								textTransform: "uppercase",
								color: deploying > 0.5 ? theme.accent : theme.muted,
								fontWeight: 600,
							}}
						>
							{deploying > 0.5 ? "Deploying" : "Local"}
						</span>
					</div>
					<div style={{ flex: 1, display: "grid", gridTemplateColumns: "1.2fr 0.8fr", minHeight: 0 }}>
						<Fieldnote />
						<div style={{ padding: 20 }}>
							<StepShell index="01" title="Sign in" hot={1 - signed * 0.3}>
								<div style={{ position: "relative", height: 60 }}>
									<div
										style={{
											height: 60,
											borderRadius: 14,
											background: theme.btnPrimaryBg,
											color: theme.btnPrimaryFg,
											display: "flex",
											alignItems: "center",
											justifyContent: "center",
											fontSize: 24,
											fontWeight: 600,
											opacity: 1 - signed,
											transform: `scale(${1 - pressIn * 0.045})`,
										}}
									>
										Sign in with Google
									</div>
									<div
										style={{
											position: "absolute",
											inset: 0,
											borderRadius: 14,
											display: "flex",
											alignItems: "center",
											justifyContent: "center",
											gap: 10,
											fontSize: 24,
											fontWeight: 600,
											opacity: signed,
											background: "rgba(47,189,174,0.12)",
											color: "#d7f7f2",
										}}
									>
										<Check on={signed} />
										Signed in
									</div>
								</div>
							</StepShell>
							<StepShell index="02" title="Operator" hot={fund}>
								<div style={{ height: 8, borderRadius: 99, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
									<div
										style={{
											width: `${lerp(16, 100, fund)}%`,
											height: "100%",
											borderRadius: 99,
											background: theme.accent,
										}}
									/>
								</div>
								<div style={{ marginTop: 10, fontSize: 20, color: funded > 0.4 ? "#d7f7f2" : theme.muted }}>
									{funded > 0.4 ? "Funded" : "Funding"}
								</div>
							</StepShell>
							<StepShell index="03" title="Deploy" hot={deploying}>
								<div
									style={{
										height: 60,
										borderRadius: 14,
										background: deploying > 0.5 ? theme.accent : theme.btnPrimaryBg,
										color: deploying > 0.5 ? "#06221e" : theme.btnPrimaryFg,
										display: "flex",
										alignItems: "center",
										justifyContent: "center",
										fontSize: 24,
										fontWeight: 600,
										transform: `scale(${1 - pressDeploy * 0.05})`,
									}}
								>
									{deploying > 0.5 ? "Deploying" : "Deploy"}
								</div>
							</StepShell>
						</div>
					</div>
				</div>
			</Glass>
		</Center>
	);
};

function Check({ on }: { on: number }) {
	return (
		<svg width={26} height={26} viewBox="0 0 26 26" aria-hidden>
			<circle cx={13} cy={13} r={11} fill="none" stroke={theme.accent} strokeWidth={1.6} />
			<path
				d="M7.5 13.2 L11.2 17 L18.5 9.2"
				fill="none"
				stroke={theme.accent}
				strokeWidth={2}
				strokeLinecap="round"
				pathLength={1}
				strokeDasharray={`${clamp(on)} 1`}
			/>
		</svg>
	);
}

export const MainnetLiveScene: React.FC<SceneRenderProps> = ({ t, sceneStart }) => {
	const fill = prS(t, sceneStart + 0.2, wordAt(3, 6) - sceneStart - 0.25, ease.inOutCubic);
	const live = prS(t, wordAt(3, 6) - 0.06, 0.42, ease.outExpo);
	const open = prS(t, wordAt(3, 14) - 0.12, 0.7, ease.inOutCubic);
	return (
		<AbsoluteFill>
			<AbsoluteFill style={{ ...center, opacity: 1 - open }}>
				<svg width={240} height={240} viewBox="0 0 220 220" style={{ position: "absolute", opacity: 1 - live }}>
					<circle cx={110} cy={110} r={86} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={2} />
					<circle
						cx={110}
						cy={110}
						r={86}
						fill="none"
						stroke={theme.accent}
						strokeWidth={3}
						strokeLinecap="round"
						pathLength={1}
						strokeDasharray={`${fill} 1`}
						transform="rotate(-90 110 110)"
					/>
				</svg>
				<div
					style={{
						fontFamily: theme.font,
						fontSize: 28,
						letterSpacing: "0.16em",
						textTransform: "uppercase",
						color: theme.muted,
						opacity: 1 - live,
					}}
				>
					Deploying
				</div>
				<div
					style={{
						position: "absolute",
						fontFamily: theme.font,
						fontWeight: 600,
						fontSize: 180,
						letterSpacing: "-0.065em",
						lineHeight: 0.9,
						color: "#f7f7f8",
						opacity: live,
						transform: `scale(${lerp(0.94, 1, live)})`,
						textShadow: "0 0 90px rgba(47,189,174,0.5)",
					}}
				>
					LIVE
				</div>
			</AbsoluteFill>
			<AbsoluteFill style={{ ...center, opacity: open }}>
				<Glass width={1500} height={820} arrive={open}>
					<div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
						<div
							style={{
								height: 64,
								display: "flex",
								alignItems: "center",
								gap: 12,
								padding: "0 18px",
								borderBottom: "1px solid rgba(255,255,255,0.08)",
								fontFamily: theme.font,
							}}
						>
							{["#ff5f57", "#febc2e", "#28c840"].map((c) => (
								<span key={c} style={{ width: 12, height: 12, borderRadius: 99, background: c }} />
							))}
							<div
								style={{
									marginLeft: 10,
									flex: 1,
									fontSize: 22,
									color: theme.muted,
									background: "rgba(0,0,0,0.35)",
									borderRadius: 10,
									padding: "8px 14px",
								}}
							>
								browser.tapehost.com
							</div>
							<span style={{ fontSize: 16, fontWeight: 700, letterSpacing: "0.12em", color: theme.accent }}>MAINNET</span>
						</div>
						<div style={{ flex: 1, minHeight: 0 }}>
							<Fieldnote live={open} tall />
						</div>
					</div>
				</Glass>
			</AbsoluteFill>
		</AbsoluteFill>
	);
};

export const GitHubAutoScene: React.FC<SceneRenderProps> = ({ t, sceneStart, progress }) => {
	const arrive = arriveAt(t, sceneStart);
	const collapse = prS(t, wordAt(4, 18) - 0.12, 0.6, ease.inOutCubic);
	const auto = prS(t, wordAt(4, 23) - 0.06, 0.4, ease.outCubic);
	const reps = [0, 1, 2].map((i) => prS(t, wordAt(4, 9) + i * 0.42, 0.35, ease.outCubic));
	const pushes = [
		{ sha: "c91b20", at: wordAt(4, 18) },
		{ sha: "4aa18e", at: wordAt(4, 23) },
		{ sha: "8f2a1c", at: wordAt(4, 29) },
	];
	return (
		<Center scale={logLerp(1, 1.03, progress)}>
			<div style={{ position: "relative", width: 1240, height: 680 }}>
				<div style={{ position: "absolute", inset: 0, opacity: 1 - collapse, display: "flex", flexDirection: "column", justifyContent: "center", gap: 16 }}>
					{reps.map((on, i) => (
						<div
							key={i}
							style={{
								opacity: on,
								transform: `translateY(${(1 - on) * 24 + i * 4}px)`,
								display: "flex",
								alignItems: "center",
								justifyContent: "space-between",
								padding: "22px 28px",
								borderRadius: 18,
								border: "1px solid rgba(255,255,255,0.1)",
								background: "rgba(12,14,20,0.8)",
								fontFamily: theme.font,
							}}
						>
							<span style={{ fontSize: 28, fontWeight: 600, letterSpacing: "-0.03em" }}>Deploy vite-storefront</span>
							<span style={{ fontSize: 18, letterSpacing: "0.14em", textTransform: "uppercase", color: theme.muted }}>Manual</span>
						</div>
					))}
				</div>
				<div style={{ position: "absolute", inset: 0, opacity: collapse }}>
					<Glass width={1240} height={680} arrive={Math.max(arrive, collapse)}>
						<div style={{ height: "100%", display: "grid", gridTemplateColumns: "0.82fr 1.18fr", fontFamily: theme.font, color: theme.fg }}>
							<div style={{ padding: 36, borderRight: "1px solid rgba(255,255,255,0.08)", display: "flex", flexDirection: "column", justifyContent: "center", gap: 22 }}>
								<div style={{ width: 84, height: 84, borderRadius: 22, background: "#fff", display: "grid", placeItems: "center" }}>
									<Img src={assets.github} style={{ width: 52, height: 52 }} />
								</div>
								<div>
									<div style={{ fontSize: 14, letterSpacing: "0.16em", textTransform: "uppercase", color: theme.muted }}>Sample</div>
									<div style={{ fontSize: 36, fontWeight: 600, letterSpacing: "-0.04em", marginTop: 6 }}>vite-storefront</div>
								</div>
								<div style={{ display: "flex", alignItems: "center", gap: 14 }}>
									<div style={{ width: 72, height: 40, borderRadius: 99, background: auto > 0.5 ? theme.accent : "rgba(255,255,255,0.12)", position: "relative" }}>
										<div
											style={{
												position: "absolute",
												top: 4,
												left: lerp(4, 36, auto),
												width: 32,
												height: 32,
												borderRadius: 99,
												background: "#fff",
											}}
										/>
									</div>
									<span style={{ fontSize: 24, fontWeight: 600 }}>Auto-deploy</span>
								</div>
							</div>
							<div style={{ padding: 32, display: "flex", flexDirection: "column", justifyContent: "center", gap: 14 }}>
								{pushes.map((row) => {
									const on = prS(t, row.at - 0.08, 0.35, ease.outCubic);
									const done = prS(t, row.at + 0.35, 0.3);
									return (
										<div
											key={row.sha}
											style={{
												opacity: on,
												transform: `translateY(${(1 - on) * 18}px)`,
												display: "flex",
												alignItems: "center",
												gap: 16,
												padding: "16px 18px",
												borderRadius: 14,
												background: "rgba(255,255,255,0.03)",
												border: "1px solid rgba(255,255,255,0.08)",
											}}
										>
											<span style={{ fontFamily: theme.mono, fontSize: 24, color: theme.muted }}>{row.sha}</span>
											<span style={{ fontSize: 22, color: "rgba(244,244,245,0.8)" }}>main</span>
											<span style={{ marginLeft: "auto", fontSize: 18, fontWeight: 700, letterSpacing: "0.12em", color: done > 0.5 ? theme.accent : theme.muted }}>
												{done > 0.5 ? "LIVE" : "BUILDING"}
											</span>
										</div>
									);
								})}
							</div>
						</div>
					</Glass>
				</div>
			</div>
		</Center>
	);
};

export const CliScene: React.FC<SceneRenderProps> = ({ t, sceneStart, progress }) => {
	const arrive = arriveAt(t, sceneStart);
	const ghost = 1 - prS(t, wordAt(5, 4) - 0.15, 0.8, ease.inQuint);
	const lines = [
		{ at: wordAt(5, 4), cmd: "tapehost login", out: "signed in" },
		{ at: wordAt(5, 12), cmd: "tapehost projects", out: "vite-storefront" },
		{ at: wordAt(5, 19), cmd: "tapehost deployments", out: "mainnet   live" },
	];
	return (
		<Center scale={logLerp(1, 1.025, progress)}>
			<div style={{ position: "relative", width: 1280, height: 720 }}>
				<div
					style={{
						position: "absolute",
						inset: 40,
						borderRadius: 24,
						border: "1px solid rgba(255,255,255,0.08)",
						opacity: ghost * 0.45,
						filter: "blur(6px)",
					}}
				/>
				<div style={{ position: "absolute", inset: 0 }}>
					<Glass width={1280} height={720} arrive={arrive}>
						<div style={{ height: "100%", background: "#05060a", fontFamily: theme.mono, color: theme.fg, padding: "28px 36px" }}>
							<div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 28 }}>
								{["#ff5f57", "#febc2e", "#28c840"].map((c) => (
									<span key={c} style={{ width: 12, height: 12, borderRadius: 99, background: c }} />
								))}
								<span style={{ marginLeft: 10, fontFamily: theme.font, fontSize: 18, color: theme.muted }}>tapehost</span>
							</div>
							{lines.map((line) => {
								if (t < line.at - 0.05) return null;
								const typed = line.cmd.slice(0, Math.max(0, Math.floor((t - line.at) * 28)));
								const done = typed.length >= line.cmd.length;
								const showOut = done && t > line.at + line.cmd.length / 28 + 0.12;
								return (
									<div key={line.cmd} style={{ marginBottom: 18 }}>
										<div style={{ fontSize: 32, lineHeight: 1.35 }}>
											<span style={{ color: "rgba(255,255,255,0.38)" }}>$ </span>
											{typed}
											{!done ? <span style={{ opacity: Math.floor(t * 3) % 2 === 0 ? 1 : 0 }}>▍</span> : null}
										</div>
										{showOut ? (
											<div style={{ fontSize: 28, color: theme.accent, marginTop: 4 }}>{line.out}</div>
										) : null}
									</div>
								);
							})}
						</div>
					</Glass>
				</div>
			</div>
		</Center>
	);
};

export const TeamScene: React.FC<SceneRenderProps> = ({ t, sceneStart }) => {
	const arrive = arriveAt(t, sceneStart);
	const invite = prS(t, wordAt(6, 6) - 0.08, 0.4, ease.outCubic);
	const joined = prS(t, wordAt(6, 7) - 0.04, 0.35, ease.outExpo);
	const link = prS(t, wordAt(6, 10) - 0.06, 0.45, ease.outCubic);
	const seats = [
		{ name: "You", role: "Owner", on: prS(t, wordAt(6, 3) - 0.1, 0.4) },
		{ name: "Member", role: "Collaborator", on: prS(t, wordAt(6, 3) + 0.12, 0.4) },
		{ name: joined > 0.5 ? "Collaborator" : "Invite", role: joined > 0.5 ? "Joined" : "Pending", on: Math.max(invite, joined) },
	];
	return (
		<Center>
			<Glass width={1180} height={560} arrive={arrive}>
				<div style={{ height: "100%", padding: "36px 48px", fontFamily: theme.font, color: theme.fg, display: "flex", flexDirection: "column" }}>
					<div style={{ fontSize: 18, letterSpacing: "0.16em", textTransform: "uppercase", color: theme.muted }}>Sample team</div>
					<div style={{ fontSize: 48, fontWeight: 600, letterSpacing: "-0.045em", marginTop: 8 }}>vite-storefront</div>
					<div style={{ position: "relative", flex: 1, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 20px" }}>
						<div style={{ position: "absolute", left: 120, right: 120, top: "50%", height: 2, background: "rgba(255,255,255,0.1)" }}>
							<div style={{ height: "100%", width: `${link * 100}%`, background: theme.accent }} />
						</div>
						{seats.map((seat) => (
							<div key={seat.role + seat.name} style={{ opacity: seat.on, transform: `translateY(${(1 - seat.on) * 20}px)`, textAlign: "center", width: 220 }}>
								<div
									style={{
										width: 96,
										height: 96,
										margin: "0 auto 14px",
										borderRadius: 99,
										display: "grid",
										placeItems: "center",
										fontSize: 28,
										fontWeight: 600,
										background: seat.role === "Pending" ? "transparent" : "rgba(47,189,174,0.16)",
										border: seat.role === "Pending" ? "1.5px dashed rgba(255,255,255,0.35)" : "1px solid rgba(47,189,174,0.5)",
										color: "#f7f7f8",
									}}
								>
									{seat.name.slice(0, 1)}
								</div>
								<div style={{ fontSize: 26, fontWeight: 600 }}>{seat.name}</div>
								<div style={{ fontSize: 18, color: theme.muted, marginTop: 4 }}>{seat.role}</div>
							</div>
						))}
					</div>
				</div>
			</Glass>
		</Center>
	);
};

export const AiStudioScene: React.FC<SceneRenderProps> = ({ t, sceneStart, progress }) => {
	const arrive = arriveAt(t, sceneStart);
	const prompt = "A landing page. Hero, catalog, and a visit page.";
	const typed = prompt.slice(0, Math.max(0, Math.floor((t - (sceneStart + 0.35)) * 22)));
	const build = prS(t, wordAt(7, 11) - 0.08, 1.6, ease.outCubic);
	const code = 1 - prS(t, wordAt(7, 11), 1.1, ease.inQuint);
	const publish = prS(t, wordAt(7, 13) - 0.05, 0.35, ease.outCubic);
	const blocks = ["Hero", "Catalog", "Visit"] as const;
	return (
		<Center scale={logLerp(1, 1.03, progress)}>
			<Glass width={1440} height={760} arrive={arrive}>
				<div style={{ height: "100%", display: "grid", gridTemplateColumns: "0.9fr 1.1fr", fontFamily: theme.font, color: theme.fg }}>
					<div style={{ padding: 28, borderRight: "1px solid rgba(255,255,255,0.08)", display: "flex", flexDirection: "column" }}>
						<div style={{ display: "flex", alignItems: "center", marginBottom: 22 }}>
							<span style={{ fontSize: 18, letterSpacing: "0.14em", textTransform: "uppercase", color: theme.muted }}>AI Studio</span>
							<span
								style={{
									marginLeft: "auto",
									fontSize: 18,
									fontWeight: 700,
									padding: "8px 14px",
									borderRadius: 10,
									background: publish > 0.5 ? theme.accent : "transparent",
									color: publish > 0.5 ? "#06221e" : theme.accent,
									border: `1px solid ${theme.accent}`,
									opacity: 0.4 + publish * 0.6,
								}}
							>
								Publish
							</span>
						</div>
						<div style={{ padding: 18, borderRadius: 16, background: "rgba(255,255,255,0.05)", fontSize: 26, lineHeight: 1.35, letterSpacing: "-0.02em", minHeight: 120 }}>
							{typed}
							<span style={{ opacity: typed.length < prompt.length && Math.floor(t * 3) % 2 === 0 ? 1 : 0 }}>▍</span>
						</div>
						<div style={{ marginTop: 18, fontSize: 22, color: theme.muted, opacity: build }}>Drafting the page.</div>
					</div>
					<div style={{ position: "relative", background: "#f3efe6" }}>
						<div
							style={{
								position: "absolute",
								inset: 0,
								padding: 28,
								fontFamily: theme.mono,
								fontSize: 20,
								lineHeight: 1.7,
								color: "rgba(23,22,20,0.35)",
								opacity: code,
							}}
						>
							{["export function Page()", "  return (", "    <Hero />", "    <Catalog />", "    <Visit />", "  )"].map((row) => (
								<div key={row}>{row}</div>
							))}
						</div>
						<div style={{ position: "absolute", inset: 0, padding: 28, opacity: build, color: "#171614" }}>
							<div style={{ fontSize: 42, fontWeight: 600, letterSpacing: "-0.045em" }}>Fieldnote</div>
							<div style={{ display: "flex", gap: 12, marginTop: 22 }}>
								{blocks.map((label, i) => {
									const s = clamp((build - i * 0.18) / 0.45);
									return (
										<div
											key={label}
											style={{
												flex: 1,
												height: 220,
												borderRadius: 16,
												background: i === 1 ? "#d5e3de" : "#e7d9c8",
												opacity: s,
												transform: `translateY(${(1 - s) * 28}px)`,
												padding: 16,
												fontSize: 22,
												fontWeight: 600,
											}}
										>
											{label}
										</div>
									);
								})}
							</div>
							<div style={{ marginTop: 16, fontSize: 16, letterSpacing: "0.14em", textTransform: "uppercase", color: "rgba(23,22,20,0.45)" }}>
								Sample · no code
							</div>
						</div>
					</div>
				</div>
			</Glass>
		</Center>
	);
};

export const AudienceScene: React.FC<SceneRenderProps> = ({ t }) => {
	const mark = prS(t, wordAt(8, 12) - 0.08, 0.45, ease.outCubic);
	const cards = [
		{ title: "Developers", at: wordAt(8, 4), body: "tapehost deploy" },
		{ title: "Teams", at: wordAt(8, 8), body: "One project" },
		{ title: "Vibecoders", at: wordAt(8, 11), body: "Describe it" },
	];
	return (
		<AbsoluteFill style={{ ...center, flexDirection: "column", gap: 36 }}>
			<div style={{ opacity: mark, transform: `translateY(${(1 - mark) * 16}px)` }}>
				<TapehostMark size={92} reveal={mark} />
			</div>
			<div style={{ display: "flex", gap: 22 }}>
				{cards.map((card) => {
					const on = prS(t, card.at - 0.1, 0.45, ease.outExpo);
					return (
						<div
							key={card.title}
							style={{
								width: 420,
								height: 280,
								borderRadius: 24,
								padding: 28,
								boxSizing: "border-box",
								border: "1px solid rgba(255,255,255,0.12)",
								background: "linear-gradient(180deg, rgba(18,20,28,0.92), rgba(8,9,14,0.88))",
								boxShadow: "0 30px 80px rgba(0,0,0,0.35)",
								opacity: on,
								transform: `translateY(${(1 - on) * 36}px)`,
								fontFamily: theme.font,
								color: theme.fg,
							}}
						>
							<div style={{ fontSize: 18, letterSpacing: "0.14em", textTransform: "uppercase", color: theme.accent }}>{card.body}</div>
							<div style={{ marginTop: 48, fontSize: 44, fontWeight: 600, letterSpacing: "-0.045em" }}>{card.title}</div>
						</div>
					);
				})}
			</div>
		</AbsoluteFill>
	);
};

const frameworks = [
	{ name: "Next.js", file: "frameworks/nextjs.svg", well: "#f4f4f5" },
	{ name: "Nuxt", file: "frameworks/nuxt.svg", well: "#06281c" },
	{ name: "Astro", file: "frameworks/astro.svg", well: "#1c1630" },
	{ name: "Svelte", file: "frameworks/svelte.svg", well: "#2a1008" },
	{ name: "Remix", file: "frameworks/remix.svg", well: "#111214" },
	{ name: "Vue", file: "frameworks/vue.svg", well: "#06281a" },
	{ name: "React", file: "frameworks/react.svg", well: "#08242c" },
	{ name: "Angular", file: "frameworks/angular.svg", well: "#2a0a12" },
	{ name: "Solid", file: "frameworks/solid.svg", well: "#0d1c30" },
	{ name: "Vite", file: "frameworks/vite.svg", well: "#1b1024" },
] as const;

function FrameworkRail({ t }: { t: number }) {
	const card = 300;
	const gap = 36;
	const step = card + gap;
	const loop = step * frameworks.length;
	const shift = -((t * 108) % loop);
	const items = [...frameworks, ...frameworks, ...frameworks];
	return (
		<div style={{ position: "absolute", left: 0, right: 0, top: 340, height: 460, overflow: "hidden" }}>
			<div style={{ display: "flex", gap, height: "100%", alignItems: "center", transform: `translate3d(${shift}px, 0, 0)` }}>
				{items.map((item, i) => {
					const center = shift + i * step + card / 2;
					const dist = Math.abs(center - 960);
					const focus = Math.max(0, 1 - dist / 620);
					const scale = 0.82 + focus * 0.24;
					const bob = Math.sin(t * 1.4 + i) * 6;
					return (
						<div key={`${item.name}-${i}`} style={{ width: card, height: 360, flex: "none", borderRadius: 32, border: `1px solid rgba(255,255,255,${0.1 + focus * 0.18})`, background: "rgba(14,16,22,0.92)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", boxShadow: `0 ${24 + focus * 20}px ${50 + focus * 30}px rgba(0,0,0,0.4)`, transform: `translateY(${bob}px) scale(${scale})` }}>
							<div style={{ width: 168, height: 168, borderRadius: 40, background: item.well, display: "grid", placeItems: "center" }}>
								<Img src={staticFile(item.file)} style={{ width: 112, height: 112, objectFit: "contain" }} />
							</div>
							<div style={{ marginTop: 22, fontFamily: theme.font, fontSize: 28, fontWeight: 650, letterSpacing: "-0.03em", color: "#f4f4f5" }}>{item.name}</div>
						</div>
					);
				})}
			</div>
		</div>
	);
}

export const RoadmapScene: React.FC<SceneRenderProps> = ({ t }) => {
	const words = [
		{ label: "Tooling", at: wordAt(9, 10) },
		{ label: "Infrastructure", at: wordAt(9, 12) },
	];
	return (
		<AbsoluteFill style={{ fontFamily: theme.font, color: theme.fg }}>
			<div style={{ padding: "150px 120px 0" }}>
				<Display t={t} at={wordAt(9, 2) - 0.08} size={78} align="left">
					Just getting started.
				</Display>
				<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, marginTop: 48 }}>
					{[
						{ label: "Tooling", at: words[0].at, note: "Ship from the terminal, the studio, or a push.", lines: ["CLI", "AI Studio", "GitHub"] },
						{ label: "Infrastructure", at: words[1].at, note: "Same project, from a free testnet to mainnet.", lines: ["Testnet", "Mainnet", "DeWeb"] },
					].map((panel) => {
						const on = prS(t, panel.at - 0.1, 0.45, ease.outCubic);
						return (
							<div key={panel.label} style={{ minHeight: 360, borderRadius: 24, border: `1px solid ${on > 0.6 ? "rgba(47,189,174,0.55)" : "rgba(255,255,255,0.12)"}`, background: on > 0.6 ? "rgba(47,189,174,0.08)" : "rgba(12,14,20,0.72)", padding: 32 }}>
								<div style={{ fontSize: 34, fontWeight: 680, letterSpacing: "-0.03em" }}>{panel.label}</div>
								<div style={{ marginTop: 10, fontSize: 18, lineHeight: 1.4, color: theme.muted }}>{panel.note}</div>
								<div style={{ marginTop: 28, display: "flex", flexDirection: "column", gap: 14 }}>
									{panel.lines.map((line) => (
										<div key={line} style={{ height: 52, borderRadius: 14, background: "rgba(255,255,255,0.04)", display: "flex", alignItems: "center", padding: "0 16px", fontSize: 22, fontWeight: 620 }}>
											{line}
										</div>
									))}
								</div>
							</div>
						);
					})}
				</div>
			</div>
		</AbsoluteFill>
	);
};

export const TestnetScene: React.FC<SceneRenderProps> = ({ t, sceneStart }) => {
	const leafIn = prS(t, wordAt(10, 13) - 0.12, 0.35, ease.outCubic);
	const leafOut = prS(t, wordAt(10, 16) + 1.05, 0.4, ease.inOutCubic);
	const leaf = leafIn * (1 - leafOut);
	const live = prS(t, wordAt(10, 30) - 0.12, 0.45, ease.outCubic);
	const ready = prS(t, sceneStart + 0.12, 1.15, ease.outCubic);
	return (
		<AbsoluteFill style={center}>
			<div style={{ width: 1280, height: 760, borderRadius: 16, overflow: "hidden", border: "1px solid rgba(255,255,255,0.12)", boxShadow: "0 40px 100px rgba(0,0,0,0.5)", display: "flex", flexDirection: "column", position: "relative" }}>
				<div style={{ height: 48, background: "#1c1d21", display: "flex", alignItems: "center", gap: 10, padding: "0 14px", flex: "none" }}>
					{["#ff5f57", "#febc2e", "#28c840"].map((c) => (
						<span key={c} style={{ width: 11, height: 11, borderRadius: 99, background: c }} />
					))}
					<div style={{ flex: 1, height: 30, borderRadius: 8, background: "#111214", display: "flex", alignItems: "center", padding: "0 12px", fontSize: 15, color: "#e8eaed", fontFamily: theme.font }}>
						<span style={{ color: "#9aa0a6" }}>https://</span>browser.tapehost.com/mallow
					</div>
					<span style={{ fontFamily: theme.font, fontSize: 12, fontWeight: 750, letterSpacing: "0.08em", color: live > 0.5 ? theme.accent : "#d7c27a" }}>{live > 0.5 ? "MAINNET" : "TESTNET"}</span>
				</div>
				<div style={{ flex: 1, minHeight: 0 }}>
					<NftSite ready={ready} />
				</div>
				<div style={{ position: "absolute", right: 28, bottom: 28, width: 360, borderRadius: 16, background: "#16181d", color: "#f4f4f5", border: "1px solid rgba(255,255,255,0.12)", padding: "14px 16px", fontFamily: theme.font, boxShadow: "0 18px 40px rgba(0,0,0,0.4)", opacity: leaf, transform: `translateY(${(1 - leaf) * 16}px)` }}>
					<div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#d7c27a" }}>
						<Img src={assets.xlayer} style={{ width: 18, height: 18 }} />
						faucet.okx.com/xlayer
					</div>
					<div style={{ marginTop: 8, fontSize: 18, fontWeight: 680 }}>10 OKB · testnet</div>
					<div style={{ marginTop: 4, fontSize: 13, color: "#a1a1aa" }}>No real money.</div>
				</div>
			</div>
		</AbsoluteFill>
	);
};

export const ViteScene: React.FC<SceneRenderProps> = ({ t }) => {
	const test = prS(t, wordAt(11, 22) - 0.08, 0.4, ease.outCubic);
	const main = prS(t, wordAt(11, 24) - 0.08, 0.4, ease.outCubic);
	const chain = prS(t, wordAt(11, 27) - 0.1, 0.45, ease.outExpo);
	return (
		<AbsoluteFill style={{ ...center, flexDirection: "column", gap: 22 }}>
			<div style={{ opacity: prS(t, wordAt(11, 8) - 0.2, 0.45, ease.outCubic), transform: `translateY(${(1 - prS(t, wordAt(11, 8) - 0.2, 0.45, ease.outCubic)) * 16}px)` }}>
				<ViteMark size={148} />
			</div>
			<Display t={t} at={wordAt(11, 8) - 0.1} size={168}>
				Vite
			</Display>
			<div style={{ display: "flex", gap: 16 }}>
				{[
					["Testnet", test],
					["Mainnet", main],
				].map(([label, on]) => (
					<div
						key={label as string}
						style={{
							minWidth: 220,
							padding: "16px 28px",
							borderRadius: 999,
							textAlign: "center",
							fontFamily: theme.font,
							fontSize: 28,
							fontWeight: 600,
							letterSpacing: "-0.03em",
							color: (on as number) > 0.5 ? "#06221e" : "#f7f7f8",
							background: (on as number) > 0.5 ? theme.accent : "transparent",
							border: `1px solid ${(on as number) > 0.5 ? theme.accent : "rgba(255,255,255,0.2)"}`,
							opacity: 0.45 + (on as number) * 0.55,
						}}
					>
						{label}
					</div>
				))}
			</div>
			<div style={{ display: "flex", alignItems: "center", gap: 14, opacity: chain, transform: `translateY(${(1 - chain) * 12}px)` }}>
				<Img src={assets.xlayer} style={{ width: 48, height: 48 }} />
				<span style={{ fontFamily: theme.font, fontSize: 32, fontWeight: 600, letterSpacing: "-0.03em", color: "#f7f7f8" }}>X Layer</span>
			</div>
		</AbsoluteFill>
	);
};

export const TeaserScene: React.FC<SceneRenderProps> = ({ t, sceneStart }) => {
	return (
		<AbsoluteFill>
			<div style={{ position: "absolute", left: 0, right: 0, top: 200, textAlign: "center" }}>
				<Display t={t} at={sceneStart - 0.05} size={64}>
					More to come.
				</Display>
			</div>
			<FrameworkRail t={t} />
		</AbsoluteFill>
	);
};

export const CtaScene: React.FC<SceneRenderProps> = ({ t, sceneStart }) => {
	const url = prS(t, wordAt(13, 10) - 0.08, 0.45, ease.outExpo);
	return (
		<AbsoluteFill style={{ ...center, flexDirection: "column", gap: 22 }}>
			<TapehostMark size={120} reveal={prS(t, sceneStart - 0.1, 0.6)} />
			<Display t={t} at={sceneStart - 0.05} size={64}>
				Tapehost
			</Display>
			<Display t={t} at={sceneStart + 0.15} size={28} weight={500} color="rgba(244,244,245,0.7)">
				Build and deploy on DeWeb
			</Display>
			<div style={{ marginTop: 8, opacity: url, transform: `translateY(${(1 - url) * 16}px)`, textAlign: "center" }}>
				<div style={{ fontFamily: theme.font, fontSize: 54, fontWeight: 600, letterSpacing: "-0.04em", color: "#f7f7f8" }}>tapehost.com</div>
				<div style={{ marginTop: 10, height: 3, background: theme.accent, transform: `scaleX(${url})`, transformOrigin: "left center" }} />
			</div>
		</AbsoluteFill>
	);
};

const sceneMap: Record<SceneCueId, React.FC<SceneRenderProps>> = {
	hook: HookScene,
	"title-beat": TitleBeatScene,
	"sign-in-deploy": SignInDeployScene,
	"mainnet-live": MainnetLiveScene,
	"github-auto": GitHubAutoScene,
	cli: CliScene,
	team: TeamScene,
	"ai-studio": AiStudioScene,
	audience: AudienceScene,
	roadmap: RoadmapScene,
	testnet: TestnetScene,
	vite: ViteScene,
	teaser: TeaserScene,
	cta: CtaScene,
};

export function renderScene(id: SceneCueId, props: SceneRenderProps) {
	const Component = sceneMap[id];
	return <Component {...props} />;
}
