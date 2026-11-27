import { api } from "@/utils/api";

/** Mirrors `@tapehost/server` `IS_CLOUD` without SSR (managed cloud or serverless). */
export const useIsCloud = () => {
	const { data: isCloud } = api.settings.isCloud.useQuery(undefined, {
		staleTime: 60_000,
	});
	const { data: isServerless } = api.settings.isServerless.useQuery(undefined, {
		staleTime: 60_000,
	});

	if (isCloud === true || isServerless === true) {
		return true;
	}

	const envServerless =
		import.meta.env.VITE_IS_SERVERLESS === "true" ||
		import.meta.env.VITE_TAPEHOST_RUNTIME === "serverless";

	if (isCloud === undefined && isServerless === undefined && envServerless) {
		return true;
	}

	return false;
};