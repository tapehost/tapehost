import { useRouter } from "next/router";
import { useCallback } from "react";
import { useDisconnect } from "wagmi";
import { toast } from "sonner";
import { resetPostHog } from "@/components/shared/analytics";
import { authClient } from "@/lib/auth-client";
import { flushSavvieSignOutState } from "@/src/lib/flush-savvie-sign-out";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/utils/api";

/** Sign out of Savvie, clear client cache, and optionally disconnect the browser wallet. */
export const useSavvieWalletExit = () => {
	const router = useRouter();
	const queryClient = useQueryClient();
	const utils = api.useUtils();
	const { disconnectAsync, isConnected } = useDisconnect();

	return useCallback(async () => {
		resetPostHog();
		const { error } = await authClient.signOut();
		if (error) {
			toast.error("Could not sign out. Try again.");
			return;
		}
		if (isConnected) {
			await disconnectAsync().catch(() => undefined);
		}
		await flushSavvieSignOutState(queryClient, utils);
		await router.replace("/login");
	}, [disconnectAsync, isConnected, queryClient, router, utils]);
};