import { useRouter } from "next/router";
import { useCallback } from "react";
import { resetPostHog } from "@/components/shared/analytics";
import { useWalletSavvieSync } from "@/src/providers/wallet-savvie-sync-provider";
import { useWalletFirstCutoverState } from "@/src/hooks/use-wallet-first-cutover";
import { useWalletAuthentication } from "@/src/hooks/use-wallet-authentication";

/** Sign out of Savvie, flush client cache, and disconnect the browser wallet (same as header Disconnect). */
export const useSavvieWalletExit = () => {
	const router = useRouter();
	const { cutover: walletFirstCutover, ready: walletCutoverReady } =
		useWalletFirstCutoverState();
	const { flushClientState } = useWalletSavvieSync();

	const onSessionCleared = useCallback(async () => {
		await flushClientState();
	}, [flushClientState]);

	const { handleDisconnect } = useWalletAuthentication({
		autoSignInOnConnect: false,
		redirectPath: null,
		onSessionCleared,
	});

	return useCallback(async () => {
		resetPostHog();
		await handleDisconnect();
		router.push(
			walletCutoverReady && walletFirstCutover ? "/login" : "/",
		);
	}, [
		handleDisconnect,
		router,
		walletCutoverReady,
		walletFirstCutover,
	]);
};