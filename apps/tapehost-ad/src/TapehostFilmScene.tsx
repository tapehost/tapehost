import { AbsoluteFill } from "remotion";
import { activeSceneAt, cue, type SceneCueId } from "./clock";
import { Atmosphere, Grade } from "./film/atmosphere";
import { Mesh } from "./film/mesh";
import { ProductDemo } from "./film/product-demo";
import { ease, prS, useSec } from "./motion-film/anim";
import { renderScene } from "./scenes/TapehostScenes";

const PRODUCT: SceneCueId[] = ["sign-in-deploy", "mainnet-live", "github-auto", "cli", "team", "ai-studio"];

const ORDER = (
	Object.entries(cue).filter((entry): entry is [SceneCueId, [number, number]] => Array.isArray(entry[1]))
);

function previous(t: number) {
	const active = activeSceneAt(t);
	const idx = ORDER.findIndex(([id]) => id === active.id);
	if (idx <= 0) return null;
	const elapsed = t - active.start;
	if (elapsed > 0.48) return null;
	const [id, range] = ORDER[idx - 1];
	return { id, start: range[0], end: range[1], k: ease.inOutCubic(elapsed / 0.48) };
}

export const TapehostFilmScene: React.FC = () => {
	const { t } = useSec();
	const active = activeSceneAt(t);
	const prev = previous(t);
	const activeProduct = PRODUCT.includes(active.id);
	const prevProduct = prev ? PRODUCT.includes(prev.id) : false;
	const enter = activeProduct && !prevProduct ? prS(t, active.start, 0.48, ease.outCubic) : activeProduct ? 1 : 0;
	const leave = !activeProduct && prevProduct && prev ? 1 - prev.k : 0;
	const productOpacity = Math.max(enter, leave);
	const showActiveScene = !activeProduct;
	const showPrevScene = prev !== null && !prevProduct && prev.id !== active.id;
	return (
		<AbsoluteFill>
			<Atmosphere />
			<Mesh />
			{productOpacity > 0.01 ? (
				<AbsoluteFill style={{ opacity: productOpacity }}>
					<ProductDemo t={t} />
				</AbsoluteFill>
			) : null}
			{showPrevScene && prev ? (
				<AbsoluteFill style={{ opacity: 1 - prev.k, transform: `translate3d(${-36 * prev.k}px, 0, 0)` }}>
					{renderScene(prev.id, {
						t,
						sceneStart: prev.start,
						progress: (t - prev.start) / Math.max(0.001, prev.end - prev.start),
					})}
				</AbsoluteFill>
			) : null}
			{showActiveScene ? (
				<AbsoluteFill
					style={{
						opacity: prev && !prevProduct ? prev.k : active.id === "hook" ? 1 : prS(t, active.start, 0.36, ease.outCubic),
						transform: prev && !prevProduct ? `translate3d(${28 * (1 - prev.k)}px, 0, 0)` : undefined,
					}}
				>
					{renderScene(active.id, { t, sceneStart: active.start, progress: active.progress })}
				</AbsoluteFill>
			) : null}
			<Grade />
		</AbsoluteFill>
	);
};

