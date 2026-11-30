import type { QueryClient } from "@tanstack/react-query";
import { clearTapehostSessionCache, TAPEHOST_SESSION_QUERY_KEY } from "@/src/hooks/use-tapehost-session";
import type { api } from "@/utils/api";

type TrpcUtils = ReturnType<typeof api.useUtils>;

/** Drop cached profile/projects so a wallet switch cannot show the prior user (PaidAid `router.refresh` equivalent). */
export const flushTapehostClientState = async (
	queryClient: QueryClient,
	utils: TrpcUtils,
	options?: { clearSession?: boolean },
) => {
	if (options?.clearSession) {
		clearTapehostSessionCache(queryClient);
	}
	await queryClient.cancelQueries();

	utils.user.get.reset();
	utils.user.getPermissions.reset();
	utils.user.session.reset();
	utils.organization.all.reset();
	utils.organization.active.reset();
	utils.project.all.reset();
	utils.project.homeStats.reset();
	utils.deployment.allCentralized.reset();

	if (options?.clearSession) {
		await queryClient.invalidateQueries({
			queryKey: TAPEHOST_SESSION_QUERY_KEY,
		});
	}
	await utils.invalidate();
};