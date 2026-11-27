import type { QueryClient } from "@tanstack/react-query";
import { clearOperatorFundingModalSessionState } from "@/lib/operator-wallet/funding-modal-session";
import {
	clearTapehostSessionCache,
	fetchTapehostSession,
	TAPEHOST_SESSION_QUERY_KEY,
} from "@/src/hooks/use-tapehost-session";
import type { api } from "@/utils/api";

type TrpcUtils = ReturnType<typeof api.useUtils>;

/** Sign-out flush: drop user-bound cache without refetching the whole tRPC tree (keeps login page responsive). */
export const flushTapehostSignOutState = async (
	queryClient: QueryClient,
	utils: TrpcUtils,
) => {
	clearTapehostSessionCache(queryClient);
	clearOperatorFundingModalSessionState();
	await queryClient.cancelQueries({ queryKey: TAPEHOST_SESSION_QUERY_KEY });

	utils.user.get.reset();
	utils.user.getPermissions.reset();
	utils.user.session.reset();
	utils.organization.all.reset();
	utils.organization.active.reset();
	utils.project.all.reset();
	utils.project.homeStats.reset();
	utils.deployment.allCentralized.reset();
	utils.operatorWallet.get.reset();

	queryClient.removeQueries({ queryKey: TAPEHOST_SESSION_QUERY_KEY });
	try {
		const session = await fetchTapehostSession();
		queryClient.setQueryData(TAPEHOST_SESSION_QUERY_KEY, session);
	} catch {
		queryClient.setQueryData(TAPEHOST_SESSION_QUERY_KEY, null);
	}
};