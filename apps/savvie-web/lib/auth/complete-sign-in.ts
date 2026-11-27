import type { QueryClient } from "@tanstack/react-query";
import type { NextRouter } from "next/router";
import {
	fetchSavvieSession,
	SAVVIE_SESSION_QUERY_KEY,
} from "@/src/hooks/use-savvie-session";

/** Prime session cache and navigate — avoids waiting on a full tRPC invalidation. */
export const completeSignInNavigation = async (
	queryClient: QueryClient,
	router: NextRouter,
	redirectPath: string,
) => {
	const session = await fetchSavvieSession();
	queryClient.setQueryData(SAVVIE_SESSION_QUERY_KEY, session);
	await router.replace(redirectPath);
};