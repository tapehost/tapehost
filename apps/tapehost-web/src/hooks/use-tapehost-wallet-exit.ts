import { useRouter } from "next/router";
import { useCallback } from "react";
import { toast } from "sonner";
import { useAccount, useDisconnect } from "wagmi";
import { resetPostHog } from "@/components/shared/analytics";
import { authClient } from "@/lib/auth-client";
import { flushTapehostSignOutState } from "@/src/lib/flush-tapehost-sign-out";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/utils/api";

/** Sign out of Tapehost, clear client cache, and disconnect the browser wallet. */
export const useTapehostWalletExit = () => {
	const router = useRouter();
	const queryClient = useQueryClient();
	const utils = api.useUtils();
	const { isConnected } = useAccount();
	const { disconnectAsync } = useDisconnect();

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
		await flushTapehostSignOutState(queryClient, utils);
		await router.replace("/login");
	}, [disconnectAsync, isConnected, queryClient, router, utils]);
};