import { api } from "@/utils/api";

export type WalletFirstCutoverState = {
	/** True when API has returned wallet auth settings. */
	ready: boolean;
	/** Wallet-first UX (dashboard entry, header wallet, no email/password). */
	cutover: boolean;
};

/**
 * Wallet-first lane tracks `settings.isWalletAuthEnabled` (authoritative).
 * `cutover` is kept as the field name for call-site stability.
 */
export const useWalletFirstCutoverState = (): WalletFirstCutoverState => {
	const { data, isPending } = api.settings.isWalletAuthEnabled.useQuery(
		undefined,
		{
			staleTime: 60_000,
			refetchOnWindowFocus: true,
		},
	);

	return {
		ready: !isPending,
		cutover: data === true,
	};
};

/** @deprecated Prefer `useWalletFirstCutoverState` when you need a loading gate. */
export const useWalletFirstCutover = (): boolean => {
	const { cutover, ready } = useWalletFirstCutoverState();
	if (!ready) return false;
	return cutover;
};