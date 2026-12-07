import { AbsoluteFill, random } from "remotion";
import { activeSceneAt, type SceneCueId, wordAt } from "../clock";
import { clamp, ease, hit, lerp, prS, useSec } from "../motion-film/anim";
import { noise2D } from "@remotion/noise";

const N = 54;
const CX = 960;
const CY = 540;

const BASE = Array.from({ length: N }, (_, i) => ({
	x: 120 + random(`tape-x-${i}`) * 1680,
	y: 70 + random(`tape-y-${i}`) * 940,
	r: 1.7 + random(`tape-r-${i}`) * 2.2,
	phase: random(`tape-p-${i}`),
}));

const EDGES: [number, number][] = [];
{
	const seen = new Set<string>();
	for (let i = 0; i < N; i++) {
		const near = BASE.map((b, j) => ({
			j,
			d: (b.x - BASE[i].x) ** 2 + (b.y - BASE[i].y) ** 2,
		}))
			.filter((n) => n.j !== i)
			.sort((a, b) => a.d - b.d)
			.slice(0, 2);
		for (const n of near) {
			const a = Math.min(i, n.j);
			const b = Math.max(i, n.j);
			const key = `${a}-${b}`;
			if (seen.has(key)) continue;
			seen.add(key);
			EDGES.push([a, b]);
		}
	}
}

const ORDER: SceneCueId[] = [
	"hook",
	"title-beat",
	"sign-in-deploy",
	"mainnet-live",
	"github-auto",
	"cli",
	"team",
	"ai-studio",
	"audience",
	"roadmap",
	"testnet",
	"vite",
	"teaser",
	"cta",
];

function calm(over: {
	pull?: number;
	dim?: number;
	accent?: number;
	ring?: number;
	horizon?: number;
	spread?: number;
	opacity?: number;
	warmth?: number;
}) {
	return {
		pull: 0,
		dim: 0,
		accent: 0.65,
		ring: 0,
		horizon: 0,
		spread: 1.18,
		opacity: 0.2,
		warmth: 0,
		...over,
	};
}

function computeHook(t: number) {
	const handful = prS(t, wordAt(0, 7) - 0.05, 1.05, ease.inOutCubic);
	const die = prS(t, wordAt(0, 21) - 0.08, 0.7, ease.inOutCubic);
	const deweb = prS(t, wordAt(0, 22) - 0.06, 1.15, ease.inOutCubic);
	const revive = prS(t, wordAt(0, 22) + 0.55, 0.7, ease.inOutCubic);
	const tape = prS(t, wordAt(0, 27) - 0.06, 1.15, ease.inOutCubic);
	const easy = prS(t, wordAt(0, 43) - 0.08, 0.7, ease.inOutCubic);
	return calm({
		pull: handful * (1 - deweb),
		dim: die * (1 - revive),
		accent: deweb,
		ring: tape * (1 - easy * 0.25),
		spread: lerp(1, 0.58, tape) * lerp(1, 0.78, easy),
		opacity: lerp(0.62, 0.9, deweb) * lerp(1, 0.7, easy),
		warmth: handful * (1 - deweb),
	});
}

function lookFor(id: SceneCueId, t: number) {
	if (id === "hook") return computeHook(t);
	if (id === "title-beat") return calm({ accent: 1, ring: 0.94, spread: 0.66, opacity: 0.58 });
	if (id === "sign-in-deploy") return calm({ accent: 0.45, spread: 1.22, opacity: 0.16 });
	if (id === "mainnet-live") return calm({ accent: 1, ring: 0.28, spread: 1.05, opacity: 0.36 });
	if (id === "github-auto") return calm({ accent: 0.35, opacity: 0.14, spread: 1.2 });
	if (id === "cli") return calm({ accent: 0.7, spread: 1.38, opacity: 0.14 });
	if (id === "team") return calm({ accent: 0.8, ring: 0.48, spread: 0.92, opacity: 0.26 });
	if (id === "ai-studio") return calm({ accent: 1, spread: 1.12, opacity: 0.2 });
	if (id === "audience") return calm({ accent: 0.9, ring: 0.72, spread: 0.86, opacity: 0.32 });
	if (id === "roadmap") return calm({ accent: 0.75, horizon: 1, spread: 1, opacity: 0.38 });
	if (id === "testnet") return calm({ accent: 0.6, spread: 1.08, opacity: 0.18 });
	if (id === "vite") return calm({ accent: 0.95, ring: 0.22, spread: 1, opacity: 0.28 });
	if (id === "teaser") return calm({ accent: 1, ring: 0.18, spread: 1.32, opacity: 0.42 });
	return calm({ accent: 1, ring: 1, spread: 0.6, opacity: 0.48 });
}

function mixLook(
	a: ReturnType<typeof calm>,
	b: ReturnType<typeof calm>,
	k: number,
) {
	return {
		pull: lerp(a.pull, b.pull, k),
		dim: lerp(a.dim, b.dim, k),
		accent: lerp(a.accent, b.accent, k),
		ring: lerp(a.ring, b.ring, k),
		horizon: lerp(a.horizon, b.horizon, k),
		spread: lerp(a.spread, b.spread, k),
		opacity: lerp(a.opacity, b.opacity, k),
		warmth: lerp(a.warmth, b.warmth, k),
	};
}

export function meshState(t: number) {
	const active = activeSceneAt(t);
	const idx = Math.max(0, ORDER.indexOf(active.id));
	const prev = ORDER[Math.max(0, idx - 1)];
	const k = idx === 0 ? 1 : prS(t, active.start, 0.7, ease.inOutCubic);
	let s = mixLook(lookFor(prev, active.start - 0.04), lookFor(active.id, t), k);
	if (active.id === "mainnet-live") {
		const burst = hit(t, wordAt(3, 6), 0.48, 0.04);
		s = {
			...s,
			opacity: lerp(s.opacity, 0.92, burst),
			spread: lerp(s.spread, 1.22, burst),
			accent: lerp(s.accent, 1, burst),
		};
	}
	return s;
}

function ink(accent: number, alpha: number) {
	const r = Math.round(lerp(244, 47, accent));
	const g = Math.round(lerp(244, 189, accent));
	const b = Math.round(lerp(245, 174, accent));
	return `rgba(${r},${g},${b},${alpha})`;
}

function place(i: number, t: number, state: ReturnType<typeof meshState>) {
	const b = BASE[i];
	let x = CX + (b.x - CX) * state.spread + noise2D(`mx${i}`, t * 0.13, 0) * 16;
	let y = CY + (b.y - CY) * state.spread + noise2D(`my${i}`, 0, t * 0.13) * 12;
	const hole = (1 - state.pull) * (1 - state.ring) * (1 - state.horizon);
	if (hole > 0) {
		const dx = x - CX;
		const dy = y - CY;
		const dist = Math.hypot(dx, dy) || 1;
		const reach = Math.max(dist, 360);
		x = lerp(x, CX + (dx / dist) * reach, hole);
		y = lerp(y, CY + (dy / dist) * reach * 0.7, hole);
	}
	if (state.pull > 0) {
		const col = i % 3;
		const row = Math.floor(i / 3);
		const ax = [480, 960, 1440][col];
		const gx = ax + ((row % 3) - 1) * 54;
		const gy = 214 + (row % 7) * 50;
		x = lerp(x, gx, state.pull);
		y = lerp(y, gy, state.pull);
	}
	if (state.ring > 0) {
		const ang = (i / N) * Math.PI * 2 + t * 0.1;
		const rad = (420 + (i % 4) * 34) * (0.78 + state.spread * 0.32);
		x = lerp(x, CX + Math.cos(ang) * rad, state.ring);
		y = lerp(y, CY + Math.sin(ang) * rad * 0.46, state.ring);
	}
	if (state.horizon > 0) {
		const hx = 80 + (i / (N - 1)) * 1760;
		const hy = 700 - (i % 5) * 16;
		x = lerp(x, hx, state.horizon);
		y = lerp(y, hy, state.horizon);
	}
	return { x, y };
}

export const Mesh: React.FC = () => {
	const { t } = useSec();
	const state = meshState(t);
	const pts = BASE.map((_, i) => place(i, t, state));
	const alive = BASE.map((b, i) => {
		const col = i % 3;
		const start = col === 2 ? 0.12 : col === 1 ? 0.7 : 1.2;
		const kill = clamp((state.dim - start) / 0.32);
		return 1 - kill * (0.25 + 0.75 * b.phase);
	});
	const spatial = (1 - state.pull) * (1 - state.ring) * (1 - state.horizon * 0.75);
	return (
		<AbsoluteFill style={{ opacity: state.opacity, pointerEvents: "none" }}>
			{state.pull > 0.03
				? [480, 960, 1440].map((x, col) => {
						const fade = col === 2 ? state.dim : col === 1 ? state.dim * 0.22 : 0;
						return (
							<div
								key={x}
								style={{
									position: "absolute",
									left: x - 120,
									top: 148,
									width: 240,
									height: 540,
									borderRadius: 36,
									opacity: state.pull * (1 - fade * 0.88),
									transform: `translateY(${(1 - state.pull) * 80}px)`,
									background:
										"linear-gradient(180deg, rgba(255,255,255,0.18), rgba(255,255,255,0.035))",
									border: "1px solid rgba(255,255,255,0.24)",
									boxShadow:
										"inset 0 1px 0 rgba(255,255,255,0.4), 0 40px 90px rgba(0,0,0,0.28)",
								}}
							/>
						);
					})
				: null}
			<svg width={1920} height={1080} viewBox="0 0 1920 1080">
				{EDGES.map(([i, j], k) => {
					const phase = ((t * 0.28 + k * 0.05) % 1) - 0.5;
					const pulse = Math.exp(-(phase * phase) * 28);
					const alpha = spatial * alive[i] * alive[j] * (0.14 + pulse * 0.45);
					if (alpha < 0.015) return null;
					return (
						<line
							key={`${i}-${j}`}
							x1={pts[i].x}
							y1={pts[i].y}
							x2={pts[j].x}
							y2={pts[j].y}
							stroke={ink(state.accent, alpha)}
							strokeWidth={1.25}
						/>
					);
				})}
				{state.ring > 0.08
					? pts.map((p, i) => {
							const q = pts[(i + 1) % N];
							return (
								<line
									key={`ring-${i}`}
									x1={p.x}
									y1={p.y}
									x2={q.x}
									y2={q.y}
									stroke={ink(state.accent, state.ring * 0.28)}
									strokeWidth={1.15}
								/>
							);
						})
					: null}
				{pts.map((p, i) => {
					const a = alive[i];
					if (a < 0.04) return null;
					const tw = 0.65 + 0.35 * Math.sin(t * 1.4 + BASE[i].phase * 6);
					return (
						<g key={i}>
							<circle cx={p.x} cy={p.y} r={BASE[i].r * 4.2} fill={ink(state.accent, 0.08 * a * tw)} />
							<circle
								cx={p.x}
								cy={p.y}
								r={BASE[i].r * (1 + state.pull * 0.45)}
								fill={ink(state.accent, (0.45 + 0.55 * tw) * a)}
							/>
						</g>
					);
				})}
			</svg>
		</AbsoluteFill>
	);
};
