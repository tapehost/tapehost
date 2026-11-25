import type { QueryClient } from "@tanstack/react-query";
import { clearSavvieSessionCache, SAVVIE_SESSION_QUERY_KEY } from "@/src/hooks/use-savvie-session";
import type { api } from "@/utils/api";

type TrpcUtils = ReturnType<typeof api.useUtils>;

/** Drop cached profile/projects so a wallet switch cannot show the prior user (PaidAid `router.refresh` equivalent). */
export const flushSavvieClientState = async (
	queryClient: QueryClient,
	utils: TrpcUtils,
) => {
	clearSavvieSessionCache(queryClient);
	await queryClient.cancelQueries();

	utils.user.get.reset();
	utils.user.getPermissions.reset();
	utils.user.session.reset();
	utils.organization.all.reset();
	utils.organization.active.reset();
	utils.project.all.reset();
	utils.project.homeStats.reset();
	utils.deployment.allCentralized.reset();

	await queryClient.invalidateQueries({
		queryKey: SAVVIE_SESSION_QUERY_KEY,
	});
	await utils.invalidate();
};