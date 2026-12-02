import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * Verlet cloth from three.js r128 `webgl_animation_cloth.html`.
 * Three logo panels, left edge pinned, wind from the left.
 */

const DAMPING = 0.028;
const DRAG = 1 - DAMPING;
const MASS = 0.1;
const GRAVITY = 981 * 0.62;
const gravity = new THREE.Vector3(0, -GRAVITY, 0).multiplyScalar(MASS);
const TIMESTEP = 16 / 1000;
const TIMESTEP_SQ = TIMESTEP * TIMESTEP;
const CONSTRAINT_PASSES = 11;
const STRETCH_LIMIT = 1.035;
const SHAPE_RESTORE = 34;
const STEADY_WIND = 82;
const WIND_SCALE = 10;
const MARK_VIEW_SCALE = 1.72;
const STEM_SHIFT_X = 22;

type FabricPattern = "windowpane" | "pinstripe" | "herringbone";

type PanelSpec = {
	corners: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
	segX: number;
	segY: number;
	pattern: FabricPattern;
	uvRepeat: [number, number];
};

const LOGO_PANELS: PanelSpec[] = [
	{
		corners: [
			new THREE.Vector3(-88.32, 91, 0),
			new THREE.Vector3(-21.12, 91, 0),
			new THREE.Vector3(-37.72, 26, 0),
			new THREE.Vector3(-106.12, 26, 0),
		],
		segX: 14,
		segY: 5,
		pattern: "windowpane",
		uvRepeat: [5, 2],
	},
	{
		corners: [
			new THREE.Vector3(40.88, 91, 0),
			new THREE.Vector3(106.12, 91, 0),
			new THREE.Vector3(90.08, 26, 0),
			new THREE.Vector3(25.08, 26, 0),
		],
		segX: 14,
		segY: 5,
		pattern: "pinstripe",
		uvRepeat: [5, 2],
	},
	{
		corners: [
			new THREE.Vector3(-37.62 + STEM_SHIFT_X, 25, 0),
			new THREE.Vector3(23.88 + STEM_SHIFT_X, 25, 0),
			new THREE.Vector3(-4.42 + STEM_SHIFT_X, -91, 0),
			new THREE.Vector3(-67.12 + STEM_SHIFT_X, -91, 0),
		],
		segX: 10,
		segY: 18,
		pattern: "herringbone",
		uvRepeat: [3, 9],
	},
];

class Particle {
	position = new THREE.Vector3();
	previous = new THREE.Vector3();
	original = new THREE.Vector3();
	pinAnchor: THREE.Vector3 | null = null;
	a = new THREE.Vector3();
	invMass = 1 / MASS;
	tmp = new THREE.Vector3();
	tmp2 = new THREE.Vector3();

	constructor(point: THREE.Vector3) {
		this.position.copy(point);
		this.previous.copy(point);
		this.original.copy(point);
	}

	addForce(force: THREE.Vector3) {
		this.a.add(this.tmp2.copy(force).multiplyScalar(this.invMass));
	}

	integrate(timesq: number) {
		const newPos = this.tmp.subVectors(this.position, this.previous);
		newPos.multiplyScalar(DRAG).add(this.position);
		newPos.add(this.a.multiplyScalar(timesq));
		this.tmp = this.previous;
		this.previous = this.position;
		this.position = newPos;
		this.a.set(0, 0, 0);
	}
}

const diff = new THREE.Vector3();

function satisfyConstraints(p1: Particle, p2: Particle, distance: number) {
	diff.subVectors(p2.position, p1.position);
	const currentDist = diff.length();
	if (currentDist === 0) {
		return;
	}
	const stretch = currentDist / distance;
	let weight = 0.5;
	if (stretch > STRETCH_LIMIT) {
		weight = 0.92;
	} else if (stretch < 0.97) {
		weight = 0.72;
	}
	const correction = diff.multiplyScalar(1 - distance / currentDist);
	const correctionHalf = correction.multiplyScalar(weight);
	p1.position.add(correctionHalf);
	p2.position.sub(correctionHalf);
}

function bilinearPoint(
	u: number,
	v: number,
	corners: PanelSpec["corners"],
	target: THREE.Vector3,
) {
	const [p0, p1, p2, p3] = corners;
	const w00 = (1 - u) * (1 - v);
	const w10 = u * (1 - v);
	const w11 = u * v;
	const w01 = (1 - u) * v;
	target.set(
		p0.x * w00 + p1.x * w10 + p2.x * w11 + p3.x * w01,
		p0.y * w00 + p1.y * w10 + p2.y * w11 + p3.y * w01,
		p0.z * w00 + p1.z * w10 + p2.z * w11 + p3.z * w01,
	);
}

type ClothPanel = {
	particles: Particle[];
	constraints: [Particle, Particle, number][];
	pins: number[];
	pinSet: Set<number>;
	windMinX: number;
	windSpan: number;
	geometry: THREE.BufferGeometry;
	mesh: THREE.Mesh;
};

function drawWeaveBase(ctx: CanvasRenderingContext2D, size: number) {
	ctx.fillStyle = "#f2eee8";
	ctx.fillRect(0, 0, size, size);
	ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
	ctx.lineWidth = 1;
	for (let x = 0; x <= size; x += 4) {
		ctx.beginPath();
		ctx.moveTo(x, 0);
		ctx.lineTo(x, size);
		ctx.stroke();
	}
	ctx.strokeStyle = "rgba(165, 158, 148, 0.28)";
	for (let y = 0; y <= size; y += 4) {
		ctx.beginPath();
		ctx.moveTo(0, y);
		ctx.lineTo(size, y);
		ctx.stroke();
	}
}

function createFabricTexture(pattern: FabricPattern) {
	const size = 256;
	const canvas = document.createElement("canvas");
	canvas.width = size;
	canvas.height = size;
	const ctx = canvas.getContext("2d");
	if (!ctx) {
		return null;
	}
	drawWeaveBase(ctx, size);

	if (pattern === "windowpane") {
		ctx.strokeStyle = "rgba(120, 112, 102, 0.35)";
		ctx.lineWidth = 2;
		for (let x = 0; x <= size; x += 32) {
			ctx.beginPath();
			ctx.moveTo(x, 0);
			ctx.lineTo(x, size);
			ctx.stroke();
		}
		for (let y = 0; y <= size; y += 32) {
			ctx.beginPath();
			ctx.moveTo(0, y);
			ctx.lineTo(size, y);
			ctx.stroke();
		}
		ctx.fillStyle = "rgba(210, 218, 232, 0.18)";
		for (let x = 0; x < size; x += 32) {
			for (let y = 0; y < size; y += 32) {
				if ((x / 32 + y / 32) % 2 === 0) {
					ctx.fillRect(x + 1, y + 1, 30, 30);
				}
			}
		}
	}

	if (pattern === "pinstripe") {
		ctx.strokeStyle = "rgba(95, 88, 80, 0.42)";
		ctx.lineWidth = 2;
		for (let x = 8; x < size; x += 16) {
			ctx.beginPath();
			ctx.moveTo(x, 0);
			ctx.lineTo(x, size);
			ctx.stroke();
		}
		ctx.strokeStyle = "rgba(200, 208, 224, 0.38)";
		ctx.lineWidth = 1;
		for (let x = 16; x < size; x += 16) {
			ctx.beginPath();
			ctx.moveTo(x, 0);
			ctx.lineTo(x, size);
			ctx.stroke();
		}
	}

	if (pattern === "herringbone") {
		ctx.strokeStyle = "rgba(108, 100, 92, 0.4)";
		ctx.lineWidth = 2;
		const step = 14;
		for (let y = -size; y < size * 2; y += step) {
			ctx.beginPath();
			ctx.moveTo(0, y);
			ctx.lineTo(size, y + size);
			ctx.stroke();
			ctx.beginPath();
			ctx.moveTo(0, y + step / 2);
			ctx.lineTo(size, y + size + step / 2);
			ctx.stroke();
		}
		ctx.strokeStyle = "rgba(224, 228, 238, 0.45)";
		for (let y = 0; y < size; y += step * 2) {
			ctx.beginPath();
			ctx.moveTo(0, y);
			ctx.lineTo(size, y);
			ctx.stroke();
		}
	}

	const texture = new THREE.CanvasTexture(canvas);
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = 8;
	return texture;
}

function createFabricMaterial(
	map: THREE.CanvasTexture | null,
	uvRepeat: [number, number],
) {
	if (map) {
		map.repeat.set(uvRepeat[0], uvRepeat[1]);
	}
	return new THREE.MeshPhysicalMaterial({
		color: 0xfaf7f3,
		map: map ?? undefined,
		roughness: 0.9,
		metalness: 0,
		sheen: 1,
		sheenRoughness: 0.52,
		sheenColor: new THREE.Color(0xfff9f2),
		side: THREE.DoubleSide,
		envMapIntensity: 0.62,
	});
}

function createLogoPanel(
	spec: PanelSpec,
	material: THREE.MeshPhysicalMaterial,
): ClothPanel {
	const { corners, segX, segY } = spec;
	const w = segX;
	const h = segY;
	const particles: Particle[] = [];
	const constraints: [Particle, Particle, number][] = [];
	const idx = (u: number, v: number) => u + v * (w + 1);
	const point = new THREE.Vector3();

	for (let v = 0; v <= h; v++) {
		for (let u = 0; u <= w; u++) {
			bilinearPoint(u / w, v / h, corners, point);
			particles.push(new Particle(point));
		}
	}

	for (let v = 0; v <= h; v++) {
		for (let u = 0; u <= w; u++) {
			const p = particles[idx(u, v)];
			if (!p) {
				continue;
			}
			const right = particles[idx(u + 1, v)];
			const down = particles[idx(u, v + 1)];
			if (right) {
				const rest = p.original.distanceTo(right.original);
				constraints.push([p, right, rest]);
			}
			if (down) {
				const rest = p.original.distanceTo(down.original);
				constraints.push([p, down, rest]);
			}
		}
	}

	for (let v = 0; v < h; v++) {
		for (let u = 0; u < w; u++) {
			const a = particles[idx(u, v)];
			const b = particles[idx(u + 1, v + 1)];
			const c = particles[idx(u + 1, v)];
			const d = particles[idx(u, v + 1)];
			if (a && b) {
				constraints.push([a, b, a.original.distanceTo(b.original)]);
			}
			if (c && d) {
				constraints.push([c, d, c.original.distanceTo(d.original)]);
			}
		}
	}

	const pins: number[] = [];
	const pinSet = new Set<number>();
	for (let v = 0; v <= h; v++) {
		const pin = idx(0, v);
		pins.push(pin);
		pinSet.add(pin);
	}

	let windMinX = Number.POSITIVE_INFINITY;
	let windMaxX = Number.NEGATIVE_INFINITY;
	for (const c of corners) {
		windMinX = Math.min(windMinX, c.x);
		windMaxX = Math.max(windMaxX, c.x);
	}
	const windSpan = Math.max(windMaxX - windMinX, 1);

	for (const pin of pins) {
		const p = particles[pin];
		if (!p) {
			continue;
		}
		const anchor = new THREE.Vector3(windMinX, p.original.y, p.original.z);
		p.pinAnchor = anchor;
		p.position.copy(anchor);
		p.previous.copy(anchor);
	}

	const positions = new Float32Array(particles.length * 3);
	for (let i = 0; i < particles.length; i++) {
		const p = particles[i]?.position;
		if (!p) {
			continue;
		}
		positions[i * 3] = p.x;
		positions[i * 3 + 1] = p.y;
		positions[i * 3 + 2] = p.z;
	}

	const uvs = new Float32Array(particles.length * 2);
	for (let v = 0; v <= h; v++) {
		for (let u = 0; u <= w; u++) {
			const i = idx(u, v);
			uvs[i * 2] = u / w;
			uvs[i * 2 + 1] = 1 - v / h;
		}
	}

	const indices: number[] = [];
	for (let v = 0; v < h; v++) {
		for (let u = 0; u < w; u++) {
			const a = idx(u, v);
			const b = idx(u + 1, v);
			const c = idx(u + 1, v + 1);
			const d = idx(u, v + 1);
			indices.push(a, b, d, b, c, d);
		}
	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
	geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
	geometry.setIndex(indices);
	geometry.computeVertexNormals();

	const mesh = new THREE.Mesh(geometry, material);
	mesh.frustumCulled = false;

	return {
		particles,
		constraints,
		pins,
		pinSet,
		windMinX,
		windSpan,
		geometry,
		mesh,
	};
}

function simulatePanel(
	panel: ClothPanel,
	now: number,
	windForce: THREE.Vector3,
) {
	const { particles, constraints, pins, geometry } = panel;
	const position = geometry.attributes.position;
	const indices = geometry.index;
	const normals = geometry.attributes.normal;
	const tmpForce = new THREE.Vector3();
	const normal = new THREE.Vector3();
	const breeze = new THREE.Vector3();
	const restore = new THREE.Vector3();
	const pinSet = panel.pinSet;
	const { windMinX, windSpan } = panel;

	if (indices && normals) {
		for (let i = 0, il = indices.count; i < il; i += 3) {
			for (let j = 0; j < 3; j++) {
				const indx = indices.getX(i + j);
				normal.fromBufferAttribute(normals, indx);
				tmpForce
					.copy(normal)
					.normalize()
					.multiplyScalar(Math.max(0, normal.dot(windForce)) * 1.35);
				particles[indx]?.addForce(tmpForce);
			}
		}
	}

	for (let i = 0; i < particles.length; i++) {
		const particle = particles[i];
		if (!particle || pinSet.has(i)) {
			continue;
		}
		const billow = Math.min(
			1,
			Math.max(0, (particle.original.x - windMinX) / windSpan),
		);
		const edgeFreedom = billow ** 1.1;
		breeze.set(
			windForce.x * (0.02 + edgeFreedom * 0.04),
			windForce.y * (0.06 + edgeFreedom * 0.08),
			(18 + edgeFreedom * 58) * WIND_SCALE * 0.11,
		);
		particle.addForce(breeze);

		const hold = (1 - billow) ** 3.5;
		restore.subVectors(particle.original, particle.position);
		restore.z *= 0.15 + edgeFreedom * 0.85;
		restore.x *= hold + edgeFreedom * 0.12;
		restore.y *= hold + edgeFreedom * 0.22;
		restore.multiplyScalar(SHAPE_RESTORE * MASS);
		particle.addForce(restore);
	}

	for (const particle of particles) {
		particle.addForce(gravity);
		particle.integrate(TIMESTEP_SQ);
	}

	for (let pass = 0; pass < CONSTRAINT_PASSES; pass++) {
		for (const [p1, p2, distance] of constraints) {
			satisfyConstraints(p1, p2, distance);
		}
	}

	for (const pin of pins) {
		const p = particles[pin];
		if (!p) {
			continue;
		}
		const anchor = p.pinAnchor ?? p.original;
		p.position.copy(anchor);
		p.previous.copy(anchor);
	}

	if (!position) {
		return;
	}
	for (let i = 0; i < particles.length; i++) {
		const v = particles[i]?.position;
		if (!v) {
			continue;
		}
		position.setXYZ(i, v.x, v.y, v.z);
	}
	position.needsUpdate = true;
	geometry.computeVertexNormals();
}

function centerGroup(group: THREE.Group) {
	const box = new THREE.Box3().setFromObject(group);
	group.position.sub(box.getCenter(new THREE.Vector3()));
}

type HeroMark3DProps = {
	className?: string;
};

export function HeroMark3D({ className }: HeroMark3DProps = {}) {
	const hostRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const host = hostRef.current;
		if (!host) {
			return;
		}
		const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

		const panelAssets = LOGO_PANELS.map((spec) => {
			const map = createFabricTexture(spec.pattern);
			const material = createFabricMaterial(map, spec.uvRepeat);
			return { spec, map, material };
		});
		const panels = panelAssets.map(({ spec, material }) =>
			createLogoPanel(spec, material),
		);
		const mark = new THREE.Group();
		for (const panel of panels) {
			mark.add(panel.mesh);
		}
		centerGroup(mark);
		mark.scale.setScalar(MARK_VIEW_SCALE);

		const scene = new THREE.Scene();

		const camera = new THREE.PerspectiveCamera(22, 1, 1, 5000);
		const box = new THREE.Box3().setFromObject(mark);
		const sphere = box.getBoundingSphere(new THREE.Sphere());
		const radius = sphere.radius * 1.04;
		const fovRad = (camera.fov * Math.PI) / 180;
		const distance = radius / Math.sin(fovRad / 2);
		camera.position.set(0, 0, distance);
		camera.lookAt(0, 0, 0);

		const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
		renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
		renderer.setClearColor(0x000000, 0);
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = 1.05;
		renderer.domElement.className = "th-mark-canvas";
		host.appendChild(renderer.domElement);

		const pmrem = new THREE.PMREMGenerator(renderer);
		pmrem.compileEquirectangularShader();
		const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
		scene.environment = envTex;
		scene.add(mark);

		scene.add(new THREE.HemisphereLight(0xffffff, 0x202028, 0.55));
		const key = new THREE.DirectionalLight(0xfff8f0, 1.35);
		key.position.set(60, 95, 120);
		scene.add(key);
		const fill = new THREE.DirectionalLight(0xd8e4ff, 0.45);
		fill.position.set(-90, 40, 70);
		scene.add(fill);
		const rim = new THREE.DirectionalLight(0xffffff, 0.55);
		rim.position.set(-40, 30, -80);
		scene.add(rim);

		const windForce = new THREE.Vector3();
		let frame = 0;
		let disposed = false;
		let visible = true;

		const resize = () => {
			const width = Math.max(host.clientWidth, 1);
			const height = Math.max(host.clientHeight, 1);
			camera.aspect = width / height;
			camera.updateProjectionMatrix();
			renderer.setSize(width, height, false);
		};
		resize();
		const resizeObserver = new ResizeObserver(resize);
		resizeObserver.observe(host);
		const visibilityObserver = new IntersectionObserver(
			(entries) => {
				visible = entries[0]?.isIntersecting ?? true;
			},
			{ threshold: 0.05 },
		);
		visibilityObserver.observe(host);

		const simulate = (now: number) => {
			const gust =
				Math.abs(Math.sin(now / 2800)) * 28 +
				Math.abs(Math.cos(now / 3900)) * 18;
			const windStrength = (STEADY_WIND + gust) * WIND_SCALE;
			windForce.set(
				windStrength * 0.28,
				(4 + Math.sin(now / 5200) * 6) * WIND_SCALE * 0.45,
				(26 + Math.abs(Math.sin(now / 3400)) * 16) * WIND_SCALE,
			);

			for (const panel of panels) {
				simulatePanel(panel, now, windForce);
			}
		};

		const animate = (now: number) => {
			if (disposed) {
				return;
			}
			frame = requestAnimationFrame(animate);
			if (!reduced && visible) {
				simulate(now);
			}
			mark.rotation.set(0, 0, 0);
			if (visible) {
				renderer.render(scene, camera);
			}
		};

		for (let i = 0; i < 64; i++) {
			simulate(800 - i * 12);
		}
		frame = requestAnimationFrame(animate);

		return () => {
			disposed = true;
			cancelAnimationFrame(frame);
			resizeObserver.disconnect();
			visibilityObserver.disconnect();
			if (renderer.domElement.parentElement === host) {
				host.removeChild(renderer.domElement);
			}
			for (const { material, map } of panelAssets) {
				material.dispose();
				map?.dispose();
			}
			envTex.dispose();
			pmrem.dispose();
			renderer.dispose();
			for (const panel of panels) {
				panel.geometry.dispose();
			}
		};
	}, []);

	return (
		<div
			ref={hostRef}
			className={className ? `th-mark-canvas-host ${className}` : "th-mark-3d"}
			aria-hidden
		/>
	);
}