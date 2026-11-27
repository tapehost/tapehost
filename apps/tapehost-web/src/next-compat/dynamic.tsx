import {
	lazy,
	Suspense,
	type ComponentType,
	type LazyExoticComponent,
} from "react";

type DynamicOptions<P> = {
	loading?: () => React.ReactNode;
	ssr?: boolean;
};

/** Next.js allows `.then((m) => m.Named)`; React `lazy()` requires `{ default }`. */
type DynamicImport<P> = () => Promise<
	{ default: ComponentType<P> } | ComponentType<P>
>;

const resolveLazyModule = <P extends object>(
	loaded: Awaited<ReturnType<DynamicImport<P>>>,
): { default: ComponentType<P> } => {
	if (typeof loaded === "function") {
		return { default: loaded as ComponentType<P> };
	}
	if (loaded && typeof loaded === "object" && "default" in loaded) {
		const def = (loaded as { default: unknown }).default;
		if (typeof def === "function") {
			return { default: def as ComponentType<P> };
		}
	}
	throw new Error(
		"dynamic(): import must resolve to a component or { default: Component }",
	);
};

export default function dynamic<P extends object = object>(
	importFn: DynamicImport<P>,
	options: DynamicOptions<P> = {},
): ComponentType<P> {
	const LazyComponent = lazy(() =>
		importFn().then(resolveLazyModule),
	) as LazyExoticComponent<ComponentType<P>>;
	const loading = options.loading;

	const DynamicComponent = (props: P) => (
		<Suspense fallback={loading ? loading() : null}>
			<LazyComponent {...props} />
		</Suspense>
	);

	return DynamicComponent;
}