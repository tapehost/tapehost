import { api } from "@/utils/api";

/**
 * Wallet-first login UI (Stage 0). Off unless the API flag or dev env is set.
 */
export const useWalletAuthEnabledQuery = () =>
	api.settings.isWalletAuthEnabled.useQuery(undefined, {
		staleTime: 60_000,
	});

export const useWalletAuthEnabled = () => {
	const { data: enabled, isPending, isError } = useWalletAuthEnabledQuery();

	if (enabled === true) {
		return true;
	}
	if (enabled === false) {
		return false;
	}

	const envEnabled = import.meta.env.VITE_TAPEHOST_WALLET_AUTH_ENABLED === "true";
	if (envEnabled) {
		return true;
	}

	// Avoid flashing "wallet disabled" while the public settings query is in flight.
	if (isPending) {
		return import.meta.env.DEV;
	}

	// API unreachable and no dev/env override.
	if (isError) {
		return false;
	}

	return false;
};