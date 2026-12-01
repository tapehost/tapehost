import {
	lazy,
	Suspense,
	type ComponentType,
	type LazyExoticComponent,
	type ReactElement,
} from "react";
import { RouteSuspenseFallback } from "@/components/shared/route-suspense-fallback";
import type { PageWithLayout } from "./AppProviders";

export type NextPageComponent = ComponentType<Record<string, never>> & PageWithLayout;

type PageModule = { default: NextPageComponent };

/**
 * Loads a Next.js-style page module and applies `getLayout` once the chunk is loaded.
 * `React.lazy` does not forward `getLayout` from the module default export.
 */
export const createLazyPage = (
	importFn: () => Promise<PageModule>,
): LazyExoticComponent<ComponentType> =>
	lazy(() =>
		importFn().then((mod) => {
			const Page = mod.default;
			const WithLayout = () => {
				const content = <Page />;
				const layout = Page.getLayout ?? ((node: ReactElement) => node);
				return layout(content);
			};
			return { default: WithLayout };
		}),
	);

export const NextPage = ({ Page }: { Page: LazyExoticComponent<ComponentType> }) => (
	<Suspense
		fallback={<RouteSuspenseFallback />}
	>
		<Page />
	</Suspense>
);