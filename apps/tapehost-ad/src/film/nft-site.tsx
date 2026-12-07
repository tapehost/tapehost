import { theme } from "../theme";

function Critter({ hue, spot }: { hue: string; spot: string }) {
	return (
		<svg viewBox="0 0 160 170" width="100%" height="100%" aria-hidden>
			<ellipse cx="80" cy="158" rx="36" ry="8" fill="rgba(42,33,24,0.12)" />
			<ellipse cx="48" cy="78" rx="16" ry="18" fill={hue} />
			<ellipse cx="112" cy="78" rx="16" ry="18" fill={hue} />
			<path d="M40 92c0-28 16-48 40-48s40 20 40 48c0 30-16 52-40 52S40 122 40 92Z" fill={hue} />
			<ellipse cx="62" cy="108" rx="14" ry="10" fill={spot} />
			<ellipse cx="100" cy="112" rx="10" ry="8" fill={spot} />
			<ellipse cx="66" cy="88" rx="7" ry="8" fill="#2a2118" />
			<ellipse cx="96" cy="88" rx="7" ry="8" fill="#2a2118" />
			<ellipse cx="68" cy="86" rx="2.2" ry="2.4" fill="#fff" />
			<ellipse cx="98" cy="86" rx="2.2" ry="2.4" fill="#fff" />
			<path d="M74 100c4 5 10 5 14 0" fill="none" stroke="#2a2118" strokeWidth="2.4" strokeLinecap="round" />
			<ellipse cx="56" cy="98" rx="6" ry="3.5" fill="#ff8f8f" opacity="0.8" />
			<ellipse cx="106" cy="98" rx="6" ry="3.5" fill="#ff8f8f" opacity="0.8" />
		</svg>
	);
}

const cast = [
	{ name: "Pip", price: "0.4 OKB", hue: "#ffb085", spot: "#f6d7b8" },
	{ name: "Moss", price: "0.55 OKB", hue: "#7dcea0", spot: "#d7f3e2" },
	{ name: "Lumen", price: "0.8 OKB", hue: "#f2d06b", spot: "#fff1c2" },
	{ name: "Nimbus", price: "0.62 OKB", hue: "#c7b0f0", spot: "#efe6ff" },
];

function Bone({ w, h }: { w: number | string; h: number }) {
	return <div style={{ width: w, height: h, borderRadius: 10, background: "rgba(42,33,24,0.08)" }} />;
}

export function NftSite({ ready = 1 }: { ready?: number }) {
	const show = ready < 0.78 ? 0 : (ready - 0.78) / 0.22;
	return (
		<div style={{ height: "100%", background: "#fff6ee", color: "#2a2118", fontFamily: theme.font, overflow: "hidden", display: "flex", flexDirection: "column", position: "relative" }}>
			<div style={{ height: "100%", display: "flex", flexDirection: "column", opacity: show }}>
			<div style={{ height: 58, display: "flex", alignItems: "center", padding: "0 22px", gap: 18 }}>
				<div style={{ width: 28, height: 28 }}>
					<Critter hue="#ffb085" spot="#f6d7b8" />
				</div>
				<span style={{ fontWeight: 750, fontSize: 18, letterSpacing: "-0.03em" }}>Mallow</span>
				<span style={{ marginLeft: 8, fontSize: 14, color: "#7a6a5c" }}>Drop</span>
				<span style={{ fontSize: 14, color: "#7a6a5c" }}>Collection</span>
				<div style={{ marginLeft: "auto", height: 32, padding: "0 14px", borderRadius: 999, background: "#2a2118", color: "#fff6ee", display: "flex", alignItems: "center", fontSize: 13, fontWeight: 650 }}>
					Connect
				</div>
			</div>
			<div style={{ flex: 1.15, minHeight: 0, display: "grid", gridTemplateColumns: "1.15fr 0.85fr", alignItems: "center", padding: "8px 28px 0" }}>
				<div>
					<div style={{ fontSize: 13, letterSpacing: "0.14em", textTransform: "uppercase", color: "#b08968" }}>A small drop</div>
					<div style={{ marginTop: 8, fontSize: 40, fontWeight: 720, letterSpacing: "-0.045em", lineHeight: 0.95 }}>Little creatures,<br />on-chain.</div>
					<div style={{ marginTop: 12, maxWidth: 420, fontSize: 16, lineHeight: 1.45, color: "#6d5c4e" }}>Four friends. One collection. Minted on X Layer and ready to visit.</div>
					<div style={{ marginTop: 16, display: "flex", alignItems: "center", gap: 16 }}>
						<div style={{ height: 40, width: 150, borderRadius: 999, background: "#ffb085", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>View the drop</div>
						<div style={{ fontSize: 14, fontWeight: 650, color: "#6d5c4e" }}>12 of 40 minted</div>
					</div>
				</div>
				<div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", height: 250 }}>
					<div style={{ width: 118, marginBottom: 10 }}>
						<Critter hue="#7dcea0" spot="#d7f3e2" />
					</div>
					<div style={{ width: 210, marginLeft: -18 }}>
						<Critter hue="#ffb085" spot="#f6d7b8" />
					</div>
				</div>
			</div>
			<div style={{ padding: "0 22px 16px" }}>
				<div style={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#b08968", marginBottom: 8 }}>The drop</div>
				<div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
					{cast.map((one) => (
						<div key={one.name} style={{ background: "#fff", borderRadius: 16, padding: 8, boxShadow: "0 10px 24px rgba(42,33,24,0.06)" }}>
							<div style={{ height: 108, borderRadius: 12, background: "#fff1e6" }}>
								<Critter hue={one.hue} spot={one.spot} />
							</div>
							<div style={{ display: "flex", justifyContent: "space-between", padding: "8px 4px 2px", fontSize: 14, fontWeight: 700 }}>
								<span>{one.name}</span>
								<span style={{ color: "#b08968" }}>{one.price}</span>
							</div>
						</div>
					))}
				</div>
			</div>
			</div>
			<div style={{ position: "absolute", inset: 0, background: "#fff6ee", opacity: 1 - show, padding: 22, display: "flex", flexDirection: "column", gap: 16, pointerEvents: "none" }}>
				<div style={{ display: "flex", gap: 12, alignItems: "center" }}>
					<Bone w={28} h={28} />
					<Bone w={90} h={16} />
					<Bone w={70} h={32} />
				</div>
				<div style={{ display: "flex", gap: 24, flex: 1 }}>
					<div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 12, justifyContent: "center" }}>
						<Bone w="70%" h={28} />
						<Bone w="54%" h={28} />
						<Bone w="40%" h={14} />
					</div>
					<Bone w={220} h={180} />
				</div>
				<div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
					{[0, 1, 2, 3].map((i) => (
						<Bone key={i} w="100%" h={120} />
					))}
				</div>
			</div>
		</div>
	);
}
