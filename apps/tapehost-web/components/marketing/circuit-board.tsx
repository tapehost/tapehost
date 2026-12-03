"use client";

import { useId } from "react";

const mainTraces = [
	// CPU <-> Left VRM & Power Stages
	"M 690 356 H 560 L 512 308 V 236 H 468",
	"M 690 368 H 548 L 496 316 V 236 H 416",
	"M 690 380 H 536 L 480 324 V 236 H 364",
	"M 690 392 H 524 L 464 332 V 236 H 312",
	"M 690 404 H 512 L 448 340 V 236 H 260",
	"M 690 416 H 500 L 432 348 V 236 H 208",
	// VRM -> Top-Left ATX Power Header
	"M 208 154 V 96 H 152",
	"M 260 154 V 86 H 152",
	"M 312 154 V 76 H 152",
	"M 364 154 V 66 H 152",
	// CPU <-> Left QFP-48 Controller (U2 at 250,420)
	"M 690 428 H 312",
	"M 690 440 H 430 L 414 424 H 312",
	"M 690 452 H 442 L 418 436 H 312",
	"M 690 464 H 454 L 426 448 H 312",
	"M 690 476 H 466 L 438 460 H 312",
	// U2 <-> Left Rear I/O Ports
	"M 188 396 H 124 L 104 376 H 82",
	"M 188 412 H 82",
	"M 188 428 H 82",
	"M 188 444 H 124 L 104 464 H 82",
	"M 226 358 V 300 L 196 270 H 82",
	"M 250 358 V 288 L 212 250 H 110",
	// U2 & CPU <-> Bottom-Left Power Transistors & SOIC Flash
	"M 226 482 V 540 L 155 585",
	"M 250 482 V 548 L 215 585",
	"M 274 482 V 556 L 275 585",
	"M 690 492 H 604 L 568 528 H 556",
	"M 690 504 H 616 L 576 544 H 556",
	"M 484 536 H 424 L 384 576 V 605",
	"M 520 562 V 632 L 490 662 H 320",
	"M 155 635 V 706 H 410",
	"M 215 635 V 718 H 410",
	"M 275 635 V 730 H 410",
	// Top Center Clock & Decoupling Bus
	"M 744 310 V 196 L 710 162 H 580",
	"M 762 310 V 178 L 736 152 H 596",
	"M 780 310 V 156",
	"M 800 310 V 146",
	"M 820 310 V 156",
	"M 838 310 V 178 L 864 152 H 1010",
	"M 856 310 V 196 L 890 162 H 1030",
	// CPU <-> Right Serpentine Memory Channels (DIMMs at x=1150..1330)
	"M 910 348 H 962 L 986 324 H 1016 L 1030 310 H 1064 L 1094 280 H 1146",
	"M 910 362 H 972 L 998 336 H 1028 L 1044 320 H 1076 L 1104 292 H 1146",
	"M 910 376 H 984 L 1012 348 H 1046 L 1062 332 H 1092 L 1116 308 H 1146",
	"M 910 390 H 1010 L 1042 358 H 1146",
	"M 910 404 H 1030 L 1062 372 H 1146",
	// Memory inter-channel & Right VRM traces
	"M 1354 140 H 1402",
	"M 1354 196 H 1402",
	"M 1354 252 H 1402",
	"M 1354 308 H 1402",
	"M 1438 140 H 1480",
	"M 1438 196 H 1480",
	"M 1438 252 H 1480",
	"M 1438 308 H 1480",
	// CPU <-> Bottom-Right QFP-64 Prover ASIC (U3 at 1160,560)
	"M 910 428 H 1016 L 1084 496 V 526 H 1096",
	"M 910 442 H 1004 L 1072 510 V 542 H 1096",
	"M 910 456 H 992 L 1060 524 V 558 H 1096",
	"M 910 470 H 980 L 1048 538 V 574 H 1096",
	"M 910 484 H 968 L 1036 552 V 590 H 1096",
	// U3 <-> Right SOIC Drivers, Transistors, Battery & LEDs
	"M 1224 532 H 1284 L 1312 504 H 1332",
	"M 1224 552 H 1332",
	"M 1224 572 H 1292 L 1320 600 H 1418",
	"M 1380 486 H 1426",
	"M 1380 550 H 1426",
	"M 1160 624 V 694",
	"M 1136 624 V 694",
	"M 1184 624 V 694",
	"M 1224 592 H 1368 L 1435 659",
	// Bottom Center Southbridge & PCIe Bus
	"M 744 530 V 662 L 704 702 H 620",
	"M 762 530 V 680 L 718 724 H 620",
	"M 780 530 V 748",
	"M 800 530 V 756",
	"M 820 530 V 748",
	"M 838 530 V 672 L 878 712 H 960",
	"M 856 530 V 654 L 896 694 H 960",
	"M 874 530 V 638 L 912 676 H 1040 V 694",
] as const;

const pulseTraces = [
	{
		d: "M 208 236 V 348 L 432 348 L 500 416 H 690",
		color: "#e4e4e7",
		dur: "3.2s",
		delay: "0s",
	},
	{
		d: "M 364 236 V 324 L 480 324 L 536 380 H 690",
		color: "#a1a1aa",
		dur: "2.8s",
		delay: "0.9s",
	},
	{
		d: "M 312 428 H 690",
		color: "#f4f4f5",
		dur: "2.4s",
		delay: "0.4s",
	},
	{
		d: "M 690 464 H 454 L 426 448 H 312",
		color: "#a1a1aa",
		dur: "3.0s",
		delay: "1.3s",
	},
	{
		d: "M 910 362 H 972 L 998 336 H 1028 L 1044 320 H 1076 L 1104 292 H 1146",
		color: "#e4e4e7",
		dur: "2.9s",
		delay: "0.2s",
	},
	{
		d: "M 1146 358 H 1042 L 1010 390 H 910",
		color: "#d4d4d8",
		dur: "2.6s",
		delay: "1.1s",
	},
	{
		d: "M 910 442 H 1004 L 1072 510 V 542 H 1096",
		color: "#f4f4f5",
		dur: "2.7s",
		delay: "0.6s",
	},
	{
		d: "M 1096 574 V 538 L 1048 538 L 980 470 H 910",
		color: "#a1a1aa",
		dur: "3.3s",
		delay: "1.7s",
	},
	{
		d: "M 800 146 V 310",
		color: "#e4e4e7",
		dur: "2.2s",
		delay: "0.5s",
	},
	{
		d: "M 800 530 V 756",
		color: "#e4e4e7",
		dur: "2.5s",
		delay: "1.0s",
	},
	{
		d: "M 856 530 V 654 L 896 694 H 960",
		color: "#d4d4d8",
		dur: "3.4s",
		delay: "0.8s",
	},
	{
		d: "M 1224 592 H 1368 L 1435 659",
		color: "#a1a1aa",
		dur: "3.1s",
		delay: "1.5s",
	},
] as const;

const vrmPhasesX = [208, 260, 312, 364, 416, 468] as const;
const dimmSlotsX = [1150, 1206, 1262, 1318] as const;
const rightCapY = [140, 196, 252, 308] as const;
const cpuPinSteps = Array.from({ length: 12 }, (_, i) => i * 12);

const sot23Locations: ReadonlyArray<[number, number, number]> = [
	[536, 162, 0],
	[574, 162, 0],
	[612, 162, 0],
	[536, 202, 180],
	[574, 202, 180],
	[612, 202, 180],
	[128, 512, 90],
	[166, 512, 90],
	[1438, 468, 0],
	[1478, 468, 0],
	[1438, 512, 180],
	[1478, 512, 180],
	[1438, 556, 0],
	[1478, 556, 0],
	[666, 590, 0],
	[666, 628, 0],
	[924, 590, 180],
	[924, 628, 180],
];

const smdLocations: ReadonlyArray<[number, number, boolean]> = [
	// Left & Top decoupling banks
	[532, 246, false],
	[558, 246, false],
	[584, 246, false],
	[610, 246, false],
	[532, 266, false],
	[558, 266, false],
	[584, 266, false],
	[610, 266, false],
	// Bottom-left ladder
	[426, 686, false],
	[454, 686, false],
	[482, 686, false],
	[510, 686, false],
	[538, 686, false],
	[426, 710, false],
	[454, 710, false],
	[482, 710, false],
	[510, 710, false],
	[538, 710, false],
	[426, 734, false],
	[454, 734, false],
	[482, 734, false],
	[510, 734, false],
	[538, 734, false],
	// Top-center array
	[628, 146, true],
	[648, 146, true],
	[952, 146, true],
	[972, 146, true],
	// Right-wing SMD passives
	[1044, 424, false],
	[1072, 424, false],
	[1100, 424, false],
	[1044, 446, false],
	[1072, 446, false],
	[1100, 446, false],
	[1272, 646, false],
	[1300, 646, false],
	[1328, 646, false],
	[1272, 668, false],
	[1300, 668, false],
	[1328, 668, false],
];

function MountingHole({ cx, cy }: { cx: number; cy: number }) {
	return (
		<g transform={`translate(${cx}, ${cy})`}>
			<circle
				r="18"
				fill="#141419"
				stroke="#28282f"
				strokeWidth="1.5"
				strokeDasharray="4 3"
			/>
			<circle r="12" fill="#1c1c21" stroke="#3f3f46" strokeWidth="2" />
			<circle r="6" fill="#030507" stroke="#52525b" strokeWidth="1" />
		</g>
	);
}

function SolidCap({
	cx,
	cy,
	r = 16,
}: {
	cx: number;
	cy: number;
	r?: number;
}) {
	return (
		<g transform={`translate(${cx}, ${cy})`}>
			<rect
				x={-r - 2}
				y={-r + 3}
				width={r * 2 + 4}
				height={r * 2 - 6}
				rx="3"
				fill="#141417"
				stroke="#32323a"
				strokeWidth="1"
			/>
			<circle
				r={r}
				fill="url(#th-cap-metal)"
				stroke="#484852"
				strokeWidth="1.5"
			/>
			<path
				d={`M ${-r * 0.55} ${-r * 0.55} A ${r * 0.78} ${r * 0.78} 0 0 0 ${-r * 0.55} ${r * 0.55}`}
				fill="none"
				stroke="#a1a1aa"
				strokeOpacity="0.55"
				strokeWidth="2.2"
				strokeLinecap="round"
			/>
			<line
				x1={-r * 0.35}
				y1="0"
				x2={r * 0.45}
				y2="0"
				stroke="#1f1f24"
				strokeWidth="1.2"
			/>
			<line
				x1="0.5"
				y1={-r * 0.4}
				x2="0.5"
				y2={r * 0.4}
				stroke="#1f1f24"
				strokeWidth="1.2"
			/>
		</g>
	);
}

function Sot23Transistor({
	x,
	y,
	rotate = 0,
}: {
	x: number;
	y: number;
	rotate?: number;
}) {
	return (
		<g transform={`translate(${x}, ${y}) rotate(${rotate})`}>
			{/* 3 metallic SOT-23 leads: 2 on left/top, 1 centered on opposite side */}
			<rect x="-7" y="-11" width="3.5" height="4" rx="0.6" fill="#64748b" />
			<rect x="3.5" y="-11" width="3.5" height="4" rx="0.6" fill="#64748b" />
			<rect x="-1.75" y="7" width="3.5" height="4" rx="0.6" fill="#64748b" />
			{/* Molded epoxy transistor body */}
			<rect
				x="-10"
				y="-7"
				width="20"
				height="14"
				rx="2"
				fill="#1c1c22"
				stroke="#373740"
				strokeWidth="1.2"
			/>
			<circle cx="-6" cy="-3" r="1.2" fill="#cbd5e1" opacity="0.85" />
		</g>
	);
}

function DpakPowerTransistor({ x, y }: { x: number; y: number }) {
	return (
		<g transform={`translate(${x}, ${y})`}>
			{/* Heatslug drain tab */}
			<rect
				x="-13"
				y="-22"
				width="26"
				height="10"
				rx="1.5"
				fill="#475569"
				stroke="#64748b"
				strokeWidth="1"
			/>
			{/* Package body */}
			<rect
				x="-17"
				y="-13"
				width="34"
				height="28"
				rx="3"
				fill="#16161a"
				stroke="#373740"
				strokeWidth="1.4"
			/>
			<line
				x1="-11"
				y1="-5"
				x2="11"
				y2="-5"
				stroke="#1e2d3d"
				strokeWidth="1.5"
			/>
			{/* Gate / Drain / Source leads */}
			<rect x="-13" y="15" width="5" height="11" rx="1" fill="#64748b" />
			<rect x="-2.5" y="15" width="5" height="7" rx="1" fill="#64748b" />
			<rect x="8" y="15" width="5" height="11" rx="1" fill="#64748b" />
		</g>
	);
}

function SmdPassive({
	x,
	y,
	vertical = false,
}: {
	x: number;
	y: number;
	vertical?: boolean;
}) {
	return (
		<g
			transform={`translate(${x}, ${y}) ${vertical ? "rotate(90)" : ""}`}
		>
			<rect x="-8" y="-3.5" width="16" height="7" rx="1.2" fill="#64748b" />
			<rect
				x="-5"
				y="-3.5"
				width="10"
				height="7"
				fill="#27272f"
				stroke="#34343d"
				strokeWidth="0.6"
			/>
		</g>
	);
}

function QfpChip({
	cx,
	cy,
	size,
	pins,
	label,
	sub,
	blinkDot = false,
}: {
	cx: number;
	cy: number;
	size: number;
	pins: number;
	label: string;
	sub: string;
	blinkDot?: boolean;
}) {
	const half = size / 2;
	const span = size - 20;
	const step = span / Math.max(pins - 1, 1);
	return (
		<g transform={`translate(${cx}, ${cy})`}>
			{Array.from({ length: pins }, (_, i) => {
				const offset = -span / 2 + i * step;
				return (
					<g key={i}>
						<rect
							x={offset - 1.5}
							y={-half - 7}
							width="3"
							height="7"
							rx="0.6"
							fill="#64748b"
						/>
						<rect
							x={offset - 1.5}
							y={half}
							width="3"
							height="7"
							rx="0.6"
							fill="#64748b"
						/>
						<rect
							x={-half - 7}
							y={offset - 1.5}
							width="7"
							height="3"
							rx="0.6"
							fill="#64748b"
						/>
						<rect
							x={half}
							y={offset - 1.5}
							width="7"
							height="3"
							rx="0.6"
							fill="#64748b"
						/>
					</g>
				);
			})}
			<rect
				x={-half}
				y={-half}
				width={size}
				height={size}
				rx="7"
				fill="url(#th-ic-pkg)"
				stroke="#383842"
				strokeWidth="1.5"
			/>
			<rect
				x={-half + 8}
				y={-half + 8}
				width={size - 16}
				height={size - 16}
				rx="4"
				fill="none"
				stroke="#26262c"
				strokeWidth="1"
			/>
			{blinkDot ? (
				<g className="th-chip-red-dot">
					<circle
						cx={-half + 14}
						cy={-half + 14}
						r="5.5"
						fill="#ef4444"
						opacity="0.28"
					/>
					<circle cx={-half + 14} cy={-half + 14} r="2.5" fill="#ef4444" />
				</g>
			) : (
				<circle cx={-half + 14} cy={-half + 14} r="2.5" fill="#a1a1aa" />
			)}
			<text
				x="0"
				y="-2"
				fill="#cbd5e1"
				fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
				fontSize="9.5"
				fontWeight="600"
				textAnchor="middle"
			>
				{label}
			</text>
			<text
				x="0"
				y="11"
				fill="#64748b"
				fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
				fontSize="7.5"
				textAnchor="middle"
			>
				{sub}
			</text>
		</g>
	);
}

function SoicChip({
	cx,
	cy,
	label,
}: {
	cx: number;
	cy: number;
	label: string;
}) {
	return (
		<g transform={`translate(${cx}, ${cy})`}>
			{[-15, -5, 5, 15].map((py) => (
				<g key={py}>
					<rect x="-24" y={py - 1.8} width="6" height="3.6" rx="0.6" fill="#64748b" />
					<rect x="18" y={py - 1.8} width="6" height="3.6" rx="0.6" fill="#64748b" />
				</g>
			))}
			<rect
				x="-18"
				y="-23"
				width="36"
				height="46"
				rx="4"
				fill="url(#th-ic-pkg)"
				stroke="#383842"
				strokeWidth="1.3"
			/>
			<circle cx="-11" cy="-16" r="2" fill="#a1a1aa" opacity="0.85" />
			<text
				x="0"
				y="3"
				fill="#94a3b8"
				fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
				fontSize="7"
				textAnchor="middle"
			>
				{label}
			</text>
		</g>
	);
}

export function CircuitBoard() {
	const id = useId();

	return (
		<div className="th-darkroom-board">
			<svg
				aria-label="Darkroom motherboard circuit connected to a glowing X Layer processor"
				className="th-darkroom-svg"
				viewBox="0 0 1600 800"
				preserveAspectRatio="xMidYMid slice"
				fill="none"
			>
				<defs>
					<pattern
						id={`${id}-pcb-grid`}
						width="32"
						height="32"
						patternUnits="userSpaceOnUse"
					>
						<path
							d="M 32 0 L 0 0 0 32"
							fill="none"
							stroke="#1f1f24"
							strokeWidth="0.85"
						/>
						<circle cx="16" cy="16" r="1" fill="#2b2b32" />
					</pattern>

					<linearGradient id="th-ic-pkg" x1="0%" y1="0%" x2="100%" y2="100%">
						<stop offset="0%" stopColor="#2d2d34" />
						<stop offset="55%" stopColor="#1b1b20" />
						<stop offset="100%" stopColor="#121216" />
					</linearGradient>

					<linearGradient id="th-cap-metal" x1="0%" y1="0%" x2="100%" y2="100%">
						<stop offset="0%" stopColor="#64748b" />
						<stop offset="50%" stopColor="#334155" />
						<stop offset="100%" stopColor="#1e293b" />
					</linearGradient>

					<radialGradient id={`${id}-die-pool`} cx="50%" cy="52.5%" r="44%">
						<stop offset="0%" stopColor="rgba(228, 228, 231, 0.12)" />
						<stop offset="35%" stopColor="rgba(228, 228, 231, 0.05)" />
						<stop offset="70%" stopColor="rgba(228, 228, 231, 0.015)" />
						<stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
					</radialGradient>
				</defs>

				{/* Matte slate-black solder-mask substrate + PCB micro-via grid */}
				<rect width="1600" height="800" fill="#141417" />
				<rect width="1600" height="800" fill={`url(#${id}-pcb-grid)`} />
				<rect width="1600" height="800" fill={`url(#${id}-die-pool)`} />

				{/* Silkscreen zone outlines & board markings */}
				<g
					stroke="#36363e"
					strokeWidth="1"
					strokeDasharray="6 4"
					opacity="0.85"
				>
					<rect x="20" y="20" width="1560" height="760" rx="16" />
					<rect x="174" y="88" width="332" height="170" rx="8" />
					<rect x="1132" y="76" width="238" height="312" rx="8" />
					<rect x="674" y="294" width="252" height="252" rx="18" />
				</g>

				{/* Corner PCB Mounting Holes */}
				<MountingHole cx={44} cy={44} />
				<MountingHole cx={1556} cy={44} />
				<MountingHole cx={44} cy={756} />
				<MountingHole cx={1556} cy={756} />

				{/* Base Copper Traces */}
				<g
					stroke="#33333b"
					strokeWidth="2.1"
					strokeLinecap="round"
					strokeLinejoin="round"
				>
					{mainTraces.map((d) => (
						<path key={d} d={d} />
					))}
				</g>

				{/* Subtle trace highlights */}
				<g
					stroke="#4b4b56"
					strokeWidth="0.9"
					strokeLinecap="round"
					strokeLinejoin="round"
					opacity="0.75"
				>
					{mainTraces.map((d) => (
						<path key={`hi-${d}`} d={d} />
					))}
				</g>

				{/* Animated Signal Pulses (layered outer bloom + crisp core, zero blur filter cost) */}
				<g strokeLinecap="round" strokeLinejoin="round">
					{pulseTraces.map((pulse, index) => (
						<g key={index}>
							<path
								d={pulse.d}
								pathLength={100}
								stroke={pulse.color}
								strokeWidth="6"
								strokeOpacity="0.22"
								strokeDasharray="6 94"
								className="th-pcb-pulse"
								style={{
									animationDuration: pulse.dur,
									animationDelay: pulse.delay,
								}}
							/>
							<path
								d={pulse.d}
								pathLength={100}
								stroke={pulse.color}
								strokeWidth="2.2"
								strokeDasharray="6 94"
								className="th-pcb-pulse"
								style={{
									animationDuration: pulse.dur,
									animationDelay: pulse.delay,
								}}
							/>
						</g>
					))}
				</g>

				{/* ==================== TOP-LEFT VRM POWER STAGE ==================== */}
				{/* 8-Pin EPS Power Header (J_PWR1) */}
				<g transform="translate(86, 56)">
					<rect
						width="66"
						height="46"
						rx="4"
						fill="#18181c"
						stroke="#34343c"
						strokeWidth="1.5"
					/>
					{[10, 26, 42, 56].map((px) => (
						<g key={px}>
							<rect
								x={px - 4}
								y="7"
								width="8"
								height="12"
								rx="1"
								fill="#101014"
								stroke="#475569"
								strokeWidth="1"
							/>
							<circle cx={px} cy="13" r="1.8" fill="#a1a1aa" />
							<rect
								x={px - 4}
								y="27"
								width="8"
								height="12"
								rx="1"
								fill="#101014"
								stroke="#475569"
								strokeWidth="1"
							/>
							<circle cx={px} cy="33" r="1.8" fill="#a1a1aa" />
						</g>
					))}
				</g>

				{/* 6-Phase Solid Caps + R22 Alloy Inductors + DrMOS MOSFETs */}
				{vrmPhasesX.map((px, i) => (
					<g key={px}>
						<SolidCap cx={px} cy={118} r={16} />
						{/* Ferrite Choke / Inductor */}
						<g transform={`translate(${px - 19}, 148)`}>
							<rect
								width="38"
								height="38"
								rx="4"
								fill="#202026"
								stroke="#3b3b44"
								strokeWidth="1.4"
							/>
							<rect
								x="4"
								y="4"
								width="30"
								height="30"
								rx="2"
								fill="#111114"
								stroke="#27272e"
								strokeWidth="1"
							/>
							<text
								x="19"
								y="23"
								fill="#64748b"
								fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
								fontSize="9"
								fontWeight="600"
								textAnchor="middle"
							>
								R22
							</text>
						</g>
						{/* DrMOS PQFN Power MOSFET */}
						<g transform={`translate(${px - 14}, 200)`}>
							<rect
								x="3"
								y="-3"
								width="22"
								height="4"
								rx="0.8"
								fill="#64748b"
							/>
							<rect
								width="28"
								height="32"
								rx="3"
								fill="#16161a"
								stroke="#383842"
								strokeWidth="1.3"
							/>
							<rect x="5" y="6" width="18" height="10" rx="1" fill="#26262d" />
							<circle
								cx="8"
								cy="24"
								r="1.8"
								fill={i % 2 === 0 ? "#cbd5e1" : "#a1a1aa"}
							/>
							{[4, 11, 18, 24].map((lx) => (
								<rect
									key={lx}
									x={lx - 1.5}
									y="32"
									width="3"
									height="5"
									fill="#64748b"
								/>
							))}
						</g>
					</g>
				))}

				{/* ==================== LEFT WING I/O, QFP-48, XTAL & DPAK TRANSISTORS ==================== */}
				{/* Left Rear High-Speed I/O Housings */}
				<g transform="translate(34, 248)">
					{[0, 62, 124, 186, 248].map((py, idx) => (
						<g key={py} transform={`translate(0, ${py})`}>
							<rect
								width="48"
								height="48"
								rx="4"
								fill="#1a1a20"
								stroke="#34343c"
								strokeWidth="1.4"
							/>
							<rect
								x="6"
								y="8"
								width="36"
								height="32"
								rx="2"
								fill="#101013"
								stroke="#28282f"
								strokeWidth="1"
							/>
							<line
								x1="40"
								y1="14"
								x2="40"
								y2="34"
								stroke={idx === 2 ? "#e4e4e7" : "#a1a1aa"}
								strokeWidth="2"
								opacity="0.7"
							/>
						</g>
					))}
				</g>

				{/* QFP-48 Controller ASIC */}
				<QfpChip
					cx={250}
					cy={420}
					size={92}
					pins={11}
					label="TAPE-IO"
					sub="XL-1952"
					blinkDot
				/>

				{/* 48.000MHz Crystal Oscillator Can (Y1) */}
				<g transform="translate(362, 336)">
					<rect x="-4" y="7" width="6" height="8" rx="1" fill="#64748b" />
					<rect x="52" y="7" width="6" height="8" rx="1" fill="#64748b" />
					<rect
						width="54"
						height="22"
						rx="11"
						fill="url(#th-cap-metal)"
						stroke="#475569"
						strokeWidth="1.4"
					/>
					<rect
						x="4"
						y="3"
						width="46"
						height="16"
						rx="8"
						fill="none"
						stroke="#94a3b8"
						strokeOpacity="0.35"
						strokeWidth="0.8"
					/>
					<text
						x="27"
						y="14"
						fill="#07080c"
						fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
						fontSize="7.5"
						fontWeight="700"
						textAnchor="middle"
					>
						48.0MHz
					</text>
				</g>

				{/* 3 DPAK Power Transistors + Lower-Left Cap Bank */}
				<DpakPowerTransistor x={155} y={608} />
				<DpakPowerTransistor x={215} y={608} />
				<DpakPowerTransistor x={275} y={608} />
				<SolidCap cx={354} cy={612} r={14} />
				<SolidCap cx={392} cy={612} r={14} />
				<SolidCap cx={354} cy={650} r={14} />
				<SolidCap cx={392} cy={650} r={14} />

				{/* SOIC-8 chips (Clock buffers & Flash ROM) */}
				<SoicChip cx={520} cy={536} label="DEWEB" />
				<SoicChip cx={664} cy={224} label="CLK0" />
				<SoicChip cx={936} cy={224} label="CLK1" />

				{/* ==================== RIGHT WING DDR5 MEMORY CHANNELS & VRM ==================== */}
				{dimmSlotsX.map((dx, slotIdx) => (
					<g key={dx} transform={`translate(${dx}, 92)`}>
						{/* Top/bottom retention latches */}
						<rect
							x="4"
							y="-10"
							width="24"
							height="10"
							rx="2"
							fill="#25252b"
							stroke="#3f3f46"
							strokeWidth="1.2"
						/>
						<rect
							x="4"
							y="280"
							width="24"
							height="10"
							rx="2"
							fill="#25252b"
							stroke="#3f3f46"
							strokeWidth="1.2"
						/>
						{/* DIMM slot housing */}
						<rect
							width="32"
							height="280"
							rx="4"
							fill="#141418"
							stroke="#35353d"
							strokeWidth="1.5"
						/>
						<line
							x1="16"
							y1="12"
							x2="16"
							y2="152"
							stroke="#0d0d10"
							strokeWidth="4"
						/>
						<line
							x1="16"
							y1="164"
							x2="16"
							y2="268"
							stroke="#0d0d10"
							strokeWidth="4"
						/>
						{/* Gold/emerald contact pins along slot */}
						<line
							x1="11"
							y1="14"
							x2="11"
							y2="266"
							stroke={slotIdx % 2 === 0 ? "#d4d4d8" : "#a1a1aa"}
							strokeOpacity="0.45"
							strokeWidth="1.5"
							strokeDasharray="2 4"
						/>
						<line
							x1="21"
							y1="14"
							x2="21"
							y2="266"
							stroke="#64748b"
							strokeOpacity="0.5"
							strokeWidth="1.5"
							strokeDasharray="2 4"
						/>
					</g>
				))}

				{/* Right VRM Capacitors & Power MOSFETs */}
				{rightCapY.map((ry) => (
					<g key={ry}>
						<SolidCap cx={1420} cy={ry} r={15} />
						<g transform={`translate(1480, ${ry - 15})`}>
							<rect
								width="32"
								height="30"
								rx="3"
								fill="#16161a"
								stroke="#383842"
								strokeWidth="1.3"
							/>
							<rect x="6" y="6" width="14" height="18" rx="1" fill="#26262d" />
							<circle cx="25" cy="9" r="1.8" fill="#a1a1aa" />
						</g>
					</g>
				))}

				{/* ==================== BOTTOM-RIGHT PROVER ASIC, PCIE, BATTERY & LEDS ==================== */}
				<QfpChip
					cx={1160}
					cy={560}
					size={104}
					pins={13}
					label="ZK-PROVER"
					sub="STATE-L2"
				/>
				<SoicChip cx={1356} cy={486} label="DRV1" />
				<SoicChip cx={1356} cy={550} label="DRV2" />

				{/* Bottom Center Caps & Chokes */}
				<SolidCap cx={676} cy={706} r={14} />
				<SolidCap cx={638} cy={706} r={14} />
				<g transform="translate(888, 720)">
					<rect
						width="36"
						height="36"
						rx="4"
						fill="#202026"
						stroke="#3b3b44"
						strokeWidth="1.3"
					/>
					<text
						x="18"
						y="22"
						fill="#64748b"
						fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
						fontSize="8.5"
						fontWeight="600"
						textAnchor="middle"
					>
						1R0
					</text>
				</g>

				{/* PCIe x16 High-Speed Bus Connector */}
				<g transform="translate(960, 694)">
					<rect
						width="408"
						height="34"
						rx="4"
						fill="#141418"
						stroke="#383840"
						strokeWidth="1.5"
					/>
					<line
						x1="16"
						y1="17"
						x2="86"
						y2="17"
						stroke="#0d0d10"
						strokeWidth="5"
					/>
					<line
						x1="98"
						y1="17"
						x2="386"
						y2="17"
						stroke="#0d0d10"
						strokeWidth="5"
					/>
					<line
						x1="18"
						y1="11"
						x2="384"
						y2="11"
						stroke="#a1a1aa"
						strokeOpacity="0.45"
						strokeWidth="1.5"
						strokeDasharray="2 3"
					/>
					<line
						x1="18"
						y1="23"
						x2="384"
						y2="23"
						stroke="#64748b"
						strokeOpacity="0.5"
						strokeWidth="1.5"
						strokeDasharray="2 3"
					/>
				</g>

				{/* CMOS / Supercap Cell Holder (BAT1) */}
				<g transform="translate(1465, 678)">
					<circle
						r="34"
						fill="#18181c"
						stroke="#383842"
						strokeWidth="2"
					/>
					<circle
						r="26"
						fill="url(#th-cap-metal)"
						stroke="#475569"
						strokeWidth="1.2"
					/>
					<path
						d="M -8 0 H 8 M 0 -8 V 8"
						stroke="#0f172a"
						strokeWidth="2"
						strokeLinecap="round"
					/>
					<rect x="-10" y="-36" width="20" height="7" rx="1.5" fill="#64748b" />
				</g>

				{/* Diagnostic SMD Status LEDs */}
				<g transform="translate(1528, 594)">
					{[
						{ y: 0, color: "#e4e4e7", label: "PWR" },
						{ y: 26, color: "#d4d4d8", label: "XL2" },
						{ y: 52, color: "#a1a1aa", label: "SEQ" },
						{ y: 78, color: "#71717a", label: "MEM" },
					].map((led) => (
						<g
							key={led.label}
							transform={`translate(0, ${led.y})`}
							className="th-hz-flicker"
						>
							<circle cx="0" cy="0" r="7" fill={led.color} opacity="0.22" />
							<circle cx="0" cy="0" r="3.2" fill={led.color} />
							<text
								x="-12"
								y="3"
								fill="#64748b"
								fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
								fontSize="7.5"
								textAnchor="end"
							>
								{led.label}
							</text>
						</g>
					))}
				</g>

				{/* Discrete SOT-23 Transistors & SMD Resistor/Capacitor Banks */}
				{sot23Locations.map(([tx, ty, rot], idx) => (
					<Sot23Transistor key={idx} x={tx} y={ty} rotate={rot} />
				))}
				{smdLocations.map(([sx, sy, vert], idx) => (
					<SmdPassive key={idx} x={sx} y={sy} vertical={vert} />
				))}

				{/* ==================== CENTRAL LGA SOCKET & SUBSTRATE ==================== */}
				<g transform="translate(800, 420)">
					{/* Outer Socket Bolster Plate */}
					<rect
						x="-110"
						y="-110"
						width="220"
						height="220"
						rx="16"
						fill="#121215"
						stroke="#383841"
						strokeWidth="2"
					/>
					{/* 4 Torx Socket Retention Screws */}
					{[
						[-92, -92],
						[92, -92],
						[-92, 92],
						[92, 92],
					].map(([sx, sy]) => (
						<g key={`${sx}-${sy}`} transform={`translate(${sx}, ${sy})`}>
							<circle
								r="7"
								fill="#1e293b"
								stroke="#475569"
								strokeWidth="1.2"
							/>
							<circle r="2.8" fill="#131317" />
						</g>
					))}

					{/* LGA Pin Array (12 metallic contacts on all 4 sides) */}
					{cpuPinSteps.map((offset) => {
						const p = -66 + offset;
						return (
							<g key={offset} fill="#d4d4d8" fillOpacity="0.82">
								<rect x={p - 2} y="-94" width="4" height="10" rx="1" />
								<rect x={p - 2} y="84" width="4" height="10" rx="1" />
								<rect x="-94" y={p - 2} width="10" height="4" rx="1" />
								<rect x="84" y={p - 2} width="10" height="4" rx="1" />
							</g>
						);
					})}

					{/* Inner Organic Substrate */}
					<rect
						x="-84"
						y="-84"
						width="168"
						height="168"
						rx="12"
						fill="#1b1b21"
						stroke="#475569"
						strokeOpacity="0.7"
						strokeWidth="1.5"
					/>

					{/* Substrate SMD Decoupling Ring around Silicon Die */}
					{[-48, -24, 0, 24, 48].map((d) => (
						<g key={d} fill="#94a3b8">
							<rect x={d - 4} y="-76" width="8" height="4" rx="0.8" />
							<rect x={d - 4} y="72" width="8" height="4" rx="0.8" />
							<rect x="-76" y={d - 4} width="4" height="8" rx="0.8" />
							<rect x="72" y={d - 4} width="4" height="8" rx="0.8" />
						</g>
					))}

					{/* Square X Layer Silicon Die + Subtle Ambient Halo */}
					<rect
						x="-64"
						y="-64"
						width="128"
						height="128"
						rx="16"
						fill="none"
						stroke="#e2e8f0"
						strokeWidth="7"
						className="th-chip-aura"
					/>
					<rect
						x="-58"
						y="-58"
						width="116"
						height="116"
						rx="12"
						fill="url(#th-ic-pkg)"
						stroke="#94a3b8"
						strokeOpacity="0.7"
						strokeWidth="1.6"
					/>
					<rect
						x="-50"
						y="-50"
						width="100"
						height="100"
						rx="8"
						fill="#141417"
						stroke="rgba(255, 255, 255, 0.16)"
						strokeWidth="1"
					/>
					<image
						href="/marketing/xlayer.svg"
						x="-32"
						y="-32"
						width="64"
						height="64"
						className="th-chip-x-glow"
					/>
				</g>

				{/* Silkscreen Board Legend */}
				<g
					fill="#475569"
					fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
					fontSize="8.5"
					letterSpacing="0.08em"
				>
					<text x="86" y="758">
						PCB // TAPEHOST-XLAYER-REV4.2
					</text>
					<text x="1488" y="758" textAnchor="end">
						CHAIN_1952 · DEWEB_BUS
					</text>
				</g>
			</svg>
		</div>
	);
}
