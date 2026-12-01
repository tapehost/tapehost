import { useWalletTapehostSync } from "@/src/providers/wallet-tapehost-sync-provider";
import { api } from "@/utils/api";

/** `user.get` only when wallet and Tapehost session are aligned (PaidAid pattern). */
export const useProtectedTapehostUser = () => {
	const { canFetchUserData } = useWalletTapehostSync();
	return api.user.get.useQuery(undefined, {
		enabled: canFetchUserData,
		placeholderData: (previous) => previous,
	});
};