import type { QueryClient } from "@tanstack/react-query";
import type { NextRouter } from "next/router";
import {
	fetchTapehostSession,
	TAPEHOST_SESSION_QUERY_KEY,
} from "@/src/hooks/use-tapehost-session";

/** Prime session cache and navigate — avoids waiting on a full tRPC invalidation. */
export const completeSignInNavigation = async (
	queryClient: QueryClient,
	router: NextRouter,
	redirectPath: string,
) => {
	const session = await fetchTapehostSession();
	queryClient.setQueryData(TAPEHOST_SESSION_QUERY_KEY, session);
	await router.replace(redirectPath);
};