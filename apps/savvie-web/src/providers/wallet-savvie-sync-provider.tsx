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
	canFetchSavvieUserData,
	resolveWalletSavvieSyncState,
	shouldFlushSavvieClientOnSyncState,
	type WalletSavvieSyncState,
} from "@/lib/wallet-auth/wallet-sync-state";
import { flushSavvieClientState } from "@/src/lib/flush-savvie-client-state";
import { useSavvieSession } from "@/src/hooks/use-savvie-session";
import { api } from "@/utils/api";

type WalletSavvieSyncContextValue = {
	syncState: WalletSavvieSyncState;
	canFetchUserData: boolean;
	sessionWalletAddress: string | null;
	connectedAddress: string | null;
	flushClientState: () => Promise<void>;
};

const WalletSavvieSyncContext = createContext<WalletSavvieSyncContextValue | null>(
	null,
);

export const WalletSavvieSyncProvider = ({ children }: { children: ReactNode }) => {
	const queryClient = useQueryClient();
	const utils = api.useUtils();
	const { address, isConnected } = useAccount();
	const {
		hasSession,
		sessionWalletAddress,
		isFetched: sessionResolved,
	} = useSavvieSession();

	const connectedAddress = isConnected && address ? address : null;

	const syncState = useMemo(
		() =>
			resolveWalletSavvieSyncState({
				hasSession,
				sessionWalletAddress,
				connectedAddress,
				sessionResolved,
			}),
		[connectedAddress, hasSession, sessionResolved, sessionWalletAddress],
	);

	const lastFlushedStateRef = useRef<WalletSavvieSyncState | null>(null);

	const flushClientState = useCallback(async () => {
		await flushSavvieClientState(queryClient, utils);
	}, [queryClient, utils]);

	useEffect(() => {
		if (!shouldFlushSavvieClientOnSyncState(syncState)) {
			lastFlushedStateRef.current = syncState;
			return;
		}
		if (lastFlushedStateRef.current === syncState) {
			return;
		}
		lastFlushedStateRef.current = syncState;
		void flushClientState();
	}, [flushClientState, syncState]);

	const value = useMemo(
		(): WalletSavvieSyncContextValue => ({
			syncState,
			canFetchUserData: canFetchSavvieUserData(syncState),
			sessionWalletAddress,
			connectedAddress,
			flushClientState,
		}),
		[
			connectedAddress,
			flushClientState,
			sessionWalletAddress,
			syncState,
		],
	);

	return (
		<WalletSavvieSyncContext.Provider value={value}>
			{children}
		</WalletSavvieSyncContext.Provider>
	);
};

export const useWalletSavvieSync = (): WalletSavvieSyncContextValue => {
	const ctx = useContext(WalletSavvieSyncContext);
	if (!ctx) {
		throw new Error(
			"useWalletSavvieSync must be used within WalletSavvieSyncProvider",
		);
	}
	return ctx;
};