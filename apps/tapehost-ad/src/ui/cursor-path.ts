import { ease } from "../motion-film/anim";

export type CursorKeyframe = { at: number; x: number; y: number; click?: boolean };

function travelSeconds(dist: number) {
	return Math.min(1.45, Math.max(1.05, 0.7 + dist / 1400));
}

/** Ease onto the target, then rest. Long gaps stay still instead of crawling. */
export function cursorAt(keyframes: CursorKeyframe[], localT: number) {
	if (keyframes.length === 0) {
		return { x: 960, y: 540, clickAt: undefined as number | undefined };
	}
	let i = 0;
	while (i < keyframes.length - 2 && localT >= keyframes[i + 1].at) i++;
	const a = keyframes[i];
	const b = keyframes[Math.min(i + 1, keyframes.length - 1)];
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const dist = Math.hypot(dx, dy);
	const travel = travelSeconds(dist);
	const depart = b.at - travel;
	const nx = dist > 1 ? -dy / dist : 0;
	const ny = dist > 1 ? dx / dist : 1;
	const bow = Math.min(36, dist * 0.07) * (i % 2 === 0 ? 1 : -1);

	let x = a.x;
	let y = a.y;
	if (localT >= depart && dist > 1) {
		const p = Math.min(1, (localT - depart) / travel);
		const k = ease.inOutCubic(p);
		const u = 1 - k;
		const cx = a.x + dx * 0.4 + nx * bow;
		const cy = a.y + dy * 0.4 + ny * bow;
		x = u * u * a.x + 2 * u * k * cx + k * k * b.x;
		y = u * u * a.y + 2 * u * k * cy + k * k * b.y;
		if (p > 0.78 && p < 1) {
			const over = Math.sin(((p - 0.78) / 0.22) * Math.PI) * Math.min(6, dist * 0.012);
			x += (dx / dist) * over;
			y += (dy / dist) * over;
		}
	} else if (b.at - a.at > 1.4 && dist > 1) {
		const glanceStart = a.at + (depart - a.at) * 0.34;
		const glanceEnd = a.at + (depart - a.at) * 0.7;
		if (localT > glanceStart && localT < glanceEnd) {
			const p = (localT - glanceStart) / (glanceEnd - glanceStart);
			const env = Math.sin(p * Math.PI);
			x = a.x + nx * 22 * env;
			y = a.y + ny * 14 * env;
		}
	}

	x += Math.sin(localT * 2.6 + i) * 0.7;
	y += Math.cos(localT * 2.1 + i) * 0.55;

	const clickFrame = keyframes.find((frame) => frame.click && Math.abs(localT - frame.at) < 0.16);
	return { x, y, clickAt: clickFrame?.at };
}
