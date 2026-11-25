import { api } from "@/utils/api";

/**
 * Wallet-first login UI (Stage 0). Off unless the API flag or dev env is set.
 */
export const useWalletAuthEnabled = () => {
	const { data: enabled } = api.settings.isWalletAuthEnabled.useQuery(undefined, {
		staleTime: 60_000,
	});

	if (enabled === true) {
		return true;
	}

	const envEnabled = import.meta.env.VITE_SAVVIE_WALLET_AUTH_ENABLED === "true";

	if (enabled === undefined && envEnabled) {
		return true;
	}

	return false;
};