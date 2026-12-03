import { useQueryClient } from "@tanstack/react-query";
import { useAccount } from "wagmi";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
} from "react";
import {
	canFetchTapehostUserData,
	resolveWalletTapehostSyncState,
	shouldFlushTapehostClientOnSyncState,
	type WalletTapehostSyncState,
} from "@/lib/wallet-auth/wallet-sync-state";
import { flushTapehostClientState } from "@/src/lib/flush-tapehost-client-state";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";
import { api } from "@/utils/api";

type WalletTapehostSyncContextValue = {
	syncState: WalletTapehostSyncState;
	canFetchUserData: boolean;
	sessionWalletAddress: string | null;
	connectedAddress: string | null;
	flushClientState: (options?: { clearSession?: boolean }) => Promise<void>;
};

const WalletTapehostSyncContext = createContext<WalletTapehostSyncContextValue | null>(
	null,
);

export const WalletTapehostSyncProvider = ({ children }: { children: ReactNode }) => {
	const queryClient = useQueryClient();
	const utils = api.useUtils();
	const { address, isConnected } = useAccount();
	const {
		hasSession,
		sessionWalletAddress,
		isFetched: sessionResolved,
	} = useTapehostSession();

	const connectedAddress = isConnected && address ? address : null;

	const syncState = useMemo(
		() =>
			resolveWalletTapehostSyncState({
				hasSession,
				sessionWalletAddress,
				connectedAddress,
				sessionResolved,
			}),
		[connectedAddress, hasSession, sessionResolved, sessionWalletAddress],
	);

	const lastFlushedStateRef = useRef<WalletTapehostSyncState | null>(null);

	const flushClientState = useCallback(
		async (options?: { clearSession?: boolean }) => {
			await flushTapehostClientState(queryClient, utils, options);
		},
		[queryClient, utils],
	);

	useEffect(() => {
		if (!shouldFlushTapehostClientOnSyncState(syncState)) {
			lastFlushedStateRef.current = syncState;
			return;
		}
		if (lastFlushedStateRef.current === syncState) {
			return;
		}
		lastFlushedStateRef.current = syncState;
		void flushClientState({ clearSession: true });
	}, [flushClientState, syncState]);

	const value = useMemo(
		(): WalletTapehostSyncContextValue => ({
			syncState,
			canFetchUserData: canFetchTapehostUserData(syncState, sessionResolved),
			sessionWalletAddress,
			connectedAddress,
			flushClientState,
		}),
		[
			connectedAddress,
			flushClientState,
			sessionResolved,
			sessionWalletAddress,
			syncState,
		],
	);

	return (
		<WalletTapehostSyncContext.Provider value={value}>
			{children}
		</WalletTapehostSyncContext.Provider>
	);
};

export const useWalletTapehostSync = (): WalletTapehostSyncContextValue => {
	const ctx = useContext(WalletTapehostSyncContext);
	if (!ctx) {
		throw new Error(
			"useWalletTapehostSync must be used within WalletTapehostSyncProvider",
		);
	}
	return ctx;
};