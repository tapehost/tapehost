import { useWalletSavvieSync } from "@/src/providers/wallet-savvie-sync-provider";
import { api } from "@/utils/api";

/** `user.get` only when wallet and Savvie session are aligned (PaidAid pattern). */
export const useProtectedSavvieUser = () => {
	const { canFetchUserData } = useWalletSavvieSync();
	return api.user.get.useQuery(undefined, {
		enabled: canFetchUserData,
	});
};