import type { ReactElement, ReactNode } from "react";

export type NextPage<P = object, IP = P> = (props: P & IP) => ReactNode;

export type AppProps<P = object> = {
	Component: NextPage<P> & {
		getLayout?: (page: ReactElement) => ReactNode;
		theme?: string;
	};
	pageProps: P;
};