import { useWalletSavvieSync } from "@/src/providers/wallet-savvie-sync-provider";
import { useSavvieSession } from "@/src/hooks/use-savvie-session";

/** Use for layout/page gating — `hasSession` is true only when server session matches the connected wallet (PaidAid aligned). */
export const useEffectiveSavvieSession = () => {
	const { syncState, canFetchUserData } = useWalletSavvieSync();
	const sessionQuery = useSavvieSession();

	return {
		...sessionQuery,
		hasSession: canFetchUserData,
		syncState,
	};
};