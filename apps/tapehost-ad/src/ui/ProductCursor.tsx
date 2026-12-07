import { hit } from "../motion-film/anim";

type ProductCursorProps = {
	x: number;
	y: number;
	clickAt?: number;
	t: number;
};

export const ProductCursor: React.FC<ProductCursorProps> = ({ x, y, clickAt, t }) => {
	const press = clickAt !== undefined ? hit(t, clickAt, 0.07, 0.02) : 0;
	return (
		<div style={{ position: "absolute", left: x, top: y, zIndex: 80, pointerEvents: "none" }}>
			{press > 0.02 ? (
				<div
					style={{
						position: "absolute",
						left: 2,
						top: 2,
						width: 18,
						height: 18,
						marginLeft: -9,
						marginTop: -9,
						borderRadius: 99,
						background: "rgba(255,255,255,0.22)",
						transform: `scale(${0.6 + press * 1.4})`,
						opacity: press * 0.8,
					}}
				/>
			) : null}
			<svg
				width={22}
				height={26}
				viewBox="0 0 22 26"
				aria-hidden
				style={{
					display: "block",
					transform: `scale(${1 - press * 0.12})`,
					transformOrigin: "4px 2px",
					filter: "drop-shadow(1px 2px 1px rgba(0,0,0,0.45))",
				}}
			>
				<path
					d="M4.2 2.2 4.4 20.4l4.1-4.2 3.5 7.2 2.7-1.3-3.5-7 5.6-.4Z"
					fill="#111111"
					stroke="#ffffff"
					strokeWidth={1.7}
					strokeLinejoin="round"
				/>
			</svg>
		</div>
	);
};
