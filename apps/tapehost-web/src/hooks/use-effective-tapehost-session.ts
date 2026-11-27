import { useWalletTapehostSync } from "@/src/providers/wallet-tapehost-sync-provider";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";

/** Use for layout/page gating — `hasSession` is true only when server session matches the connected wallet (PaidAid aligned). */
export const useEffectiveTapehostSession = () => {
	const { syncState, canFetchUserData } = useWalletTapehostSync();
	const sessionQuery = useTapehostSession();

	return {
		...sessionQuery,
		hasSession: canFetchUserData,
		syncState,
	};
};