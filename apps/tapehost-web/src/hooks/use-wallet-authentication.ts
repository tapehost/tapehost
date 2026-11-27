import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import { completeSignInNavigation } from "@/lib/auth/complete-sign-in";
import {
	fetchTapehostSession,
	TAPEHOST_SESSION_QUERY_KEY,
} from "@/src/hooks/use-tapehost-session";
import { toast } from "sonner";
import {
	useAccount,
	useDisconnect,
	useSignMessage,
	useSwitchChain,
} from "wagmi";
import { useEvmWalletConnect } from "@/lib/wagmi/use-evm-wallet-connect";
import { authClient } from "@/lib/auth-client";
import {
	WalletAuthApiError,
	requestWalletChallenge,
	verifyWalletAuth,
} from "@/lib/wallet-auth/wallet-auth-api";
import {
	type WalletLoginUiState,
	isSupportedAuthChain,
	isUserRejectedSignError,
	normalizeWalletAddress,
} from "@/lib/wallet-auth/wallet-login-state";
import {
	chainIdToName,
	getDefaultWalletAuthChainId,
	getSupportedWalletAuthChainIds,
} from "@/lib/wallet-auth/supported-chains";
export type WalletAuthenticationOptions = {
	/** When false, connecting a wallet does not start SIWE until the user clicks Sign in. */
	autoSignInOnConnect?: boolean;
	/** After sign-in, navigate here. `null` stays on the current page and refreshes session data. */
	redirectPath?: string | null;
	/** Runs after SIWE succeeds (before redirect). */
	onAuthenticated?: () => void | Promise<void>;
	/** End the Tapehost session when the browser wallet address changes or disconnects. */
	clearSessionOnWalletChange?: boolean;
	/** After a wallet switch, start SIWE (independent of `autoSignInOnConnect`). */
	signInOnWalletChange?: boolean;
	/** Runs after `authClient.signOut` from wallet change/disconnect. */
	onSessionCleared?: () => void | Promise<void>;
	/** Shown while completing sign-in navigation (session + redirect). */
	onRedirecting?: (redirecting: boolean) => void;
};

export const useWalletAuthentication = (
	options: WalletAuthenticationOptions = {},
) => {
	const autoSignInOnConnect = options.autoSignInOnConnect ?? true;
	const redirectPath =
		options.redirectPath === undefined
			? "/home"
			: options.redirectPath;
	const router = useRouter();
	const onAuthenticated = options.onAuthenticated;
	const onSessionCleared = options.onSessionCleared;
	const onRedirecting = options.onRedirecting;
	const clearSessionOnWalletChange = options.clearSessionOnWalletChange ?? true;
	const signInOnWalletChange = options.signInOnWalletChange ?? false;
	const allowedChainIds = useMemo(() => getSupportedWalletAuthChainIds(), []);
	const preferredChainId = useMemo(() => getDefaultWalletAuthChainId(), []);

	const [uiState, setUiState] = useState<WalletLoginUiState>("disconnected");
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const authenticateLock = useRef(false);
	const prevConnectedAddressRef = useRef<string | null>(null);
	const onAuthenticatedRef = useRef(onAuthenticated);
	const onSessionClearedRef = useRef(onSessionCleared);
	const onRedirectingRef = useRef(onRedirecting);
	const queryClient = useQueryClient();

	onAuthenticatedRef.current = onAuthenticated;
	onSessionClearedRef.current = onSessionCleared;
	onRedirectingRef.current = onRedirecting;

	const { address, chainId, isConnected, isConnecting, connector } =
		useAccount();
	const { openWalletModal } = useEvmWalletConnect();
	const { disconnectAsync } = useDisconnect();
	const { switchChainAsync, isPending: isSwitchingChain } = useSwitchChain();
	const { signMessageAsync, isPending: isSigning } = useSignMessage();

	const resetErrors = useCallback(() => setErrorMessage(null), []);

	const clearTapehostSession = useCallback(async () => {
		await authClient.signOut().catch(() => undefined);
		await onSessionClearedRef.current?.();
		setUiState("disconnected");
	}, []);

	const runAuthenticate = useCallback(async () => {
		if (!address || chainId === undefined) {
			setErrorMessage("Connect a wallet before signing in.");
			setUiState("disconnected");
			return;
		}
		if (!isSupportedAuthChain(chainId, allowedChainIds)) {
			setUiState("unsupported_network");
			setErrorMessage(
				`Switch to ${chainIdToName(preferredChainId)} to sign in. Your wallet is on ${chainIdToName(chainId)}.`,
			);
			return;
		}
		if (authenticateLock.current) return;
		authenticateLock.current = true;

		try {
			setUiState("awaiting_signature");
			setErrorMessage(null);

			const challenge = await requestWalletChallenge(address, chainId);
			setUiState("signing");

			const signature = await signMessageAsync({
				message: challenge.message,
			});

			setUiState("verifying");
			await verifyWalletAuth({
				challengeId: challenge.challengeId,
				message: challenge.message,
				signature,
			});

			const session = await authClient.getSession();
			if (!session.data?.session) {
				throw new WalletAuthApiError(
					"Sign-in succeeded but no session was found. Try again.",
					500,
				);
			}

			setUiState("redirecting");
			onRedirectingRef.current?.(true);
			toast.success("Signed in with wallet");
			await onAuthenticatedRef.current?.();
			if (redirectPath) {
				await completeSignInNavigation(queryClient, router, redirectPath);
			} else {
				const session = await fetchTapehostSession();
				queryClient.setQueryData(TAPEHOST_SESSION_QUERY_KEY, session);
			}
		} catch (error) {
			onRedirectingRef.current?.(false);
			setUiState(
				isUserRejectedSignError(error) ? "signature_rejected" : "verification_failed",
			);
			if (isUserRejectedSignError(error)) {
				setErrorMessage("Signature request was rejected. Try again when ready.");
				return;
			}
			if (error instanceof WalletAuthApiError) {
				setErrorMessage(error.message);
				return;
			}
			setErrorMessage(
				"Could not complete wallet sign-in. Check your connection and try again.",
			);
		} finally {
			authenticateLock.current = false;
		}
	}, [
		address,
		allowedChainIds,
		chainId,
		preferredChainId,
		queryClient,
		redirectPath,
		router,
		signMessageAsync,
	]);

	const handleConnect = useCallback(async () => {
		resetErrors();
		if (isConnected && address) {
			await runAuthenticate();
			return;
		}

		try {
			setUiState("connecting");
			await openWalletModal();
		} catch (error) {
			setUiState("wallet_unavailable");
			setErrorMessage(
				isUserRejectedSignError(error)
					? "Wallet connection was cancelled."
					: "Could not open your wallet. Install or unlock an EVM wallet and try again.",
			);
		}
	}, [address, isConnected, openWalletModal, resetErrors, runAuthenticate]);

	const handleSwitchNetwork = useCallback(async () => {
		resetErrors();
		try {
			await switchChainAsync({ chainId: preferredChainId });
			setUiState("disconnected");
			setErrorMessage(null);
			toast.message(
				`Switched to ${chainIdToName(preferredChainId)}. Click Connect Wallet to continue.`,
			);
		} catch (error) {
			if (isUserRejectedSignError(error)) {
				setErrorMessage("Network switch was cancelled.");
			} else {
				setErrorMessage(
					`Could not switch networks. In your wallet, select ${chainIdToName(preferredChainId)} (chain ID ${preferredChainId}), then retry.`,
				);
			}
		}
	}, [preferredChainId, resetErrors, switchChainAsync]);

	const handleRetry = useCallback(() => {
		resetErrors();
		void runAuthenticate();
	}, [resetErrors, runAuthenticate]);

	const handleDisconnect = useCallback(async () => {
		resetErrors();
		authenticateLock.current = false;
		if (clearSessionOnWalletChange) {
			await clearTapehostSession();
		}
		await disconnectAsync();
		setUiState("disconnected");
	}, [clearTapehostSession, clearSessionOnWalletChange, disconnectAsync, resetErrors]);

	useEffect(() => {
		if (!isConnected || !address) {
			prevConnectedAddressRef.current = null;
			return;
		}

		const normalized = normalizeWalletAddress(address);
		const previous = prevConnectedAddressRef.current;
		if (previous && previous !== normalized) {
			authenticateLock.current = false;
			void (async () => {
				if (clearSessionOnWalletChange) {
					await clearTapehostSession();
				}
				if (signInOnWalletChange) {
					await runAuthenticate();
				}
			})();
		}
		prevConnectedAddressRef.current = normalized;
	}, [
		address,
		clearTapehostSession,
		clearSessionOnWalletChange,
		isConnected,
		runAuthenticate,
		signInOnWalletChange,
	]);

	useEffect(() => {
		if (isConnecting) {
			setUiState("connecting");
			return;
		}
		if (!isConnected) {
			if (
				uiState !== "wallet_unavailable" &&
				uiState !== "verification_failed" &&
				uiState !== "signature_rejected"
			) {
				setUiState("disconnected");
			}
			return;
		}

		if (chainId !== undefined && !isSupportedAuthChain(chainId, allowedChainIds)) {
			setUiState("unsupported_network");
			return;
		}

		if (
			!autoSignInOnConnect &&
			uiState === "connecting" &&
			isConnected &&
			address
		) {
			setUiState("disconnected");
		}

		if (
			autoSignInOnConnect &&
			uiState === "connecting" &&
			isConnected &&
			address &&
			chainId !== undefined &&
			isSupportedAuthChain(chainId, allowedChainIds)
		) {
			void runAuthenticate();
		}
	}, [
		address,
		allowedChainIds,
		autoSignInOnConnect,
		chainId,
		isConnected,
		isConnecting,
		runAuthenticate,
		uiState,
	]);

	const signInBusy =
		uiState === "awaiting_signature" ||
		uiState === "signing" ||
		uiState === "verifying" ||
		uiState === "redirecting" ||
		isSigning ||
		isSwitchingChain;

	const busy = signInBusy || uiState === "connecting";

	return {
		uiState,
		errorMessage,
		address,
		chainId,
		connectorName: connector?.name,
		preferredChainId,
		preferredChainName: chainIdToName(preferredChainId),
		busy,
		signInBusy,
		handleConnect,
		handleSwitchNetwork,
		handleRetry,
		handleDisconnect,
		isConnected,
		runAuthenticate,
	};
};