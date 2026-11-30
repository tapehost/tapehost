import copy from "copy-to-clipboard";
import { ChevronDown, Wallet } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { useDisconnect } from "wagmi";
import {
	AddressBlob,
	ExplorerAddress,
} from "@/components/wallet/explorer-address";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { chainIdToName } from "@/lib/wallet-auth/supported-chains";
import { shortenWalletAddress } from "@/lib/wallet-auth/wallet-login-state";
import { authClient } from "@/lib/auth-client";
import { useEvmWalletConnect } from "@/lib/wagmi/use-evm-wallet-connect";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";
import { useWalletTapehostSync } from "@/src/providers/wallet-tapehost-sync-provider";
import { useTapehostWalletExit } from "@/src/hooks/use-tapehost-wallet-exit";
import { useWalletAuthentication } from "@/src/hooks/use-wallet-authentication";
import { api } from "@/utils/api";

export const TapehostWalletControl = () => {
	const menuId = useId();
	const { openWalletModal } = useEvmWalletConnect();
	const { disconnectAsync } = useDisconnect();
	const exitWalletSession = useTapehostWalletExit();
	const utils = api.useUtils();
	const { syncState, flushClientState } = useWalletTapehostSync();
	const { refetch: refetchSession } = useTapehostSession();

	const onAuthenticated = useCallback(async () => {
		await refetchSession();
		await utils.user.get.invalidate();
		await utils.project.all.invalidate();
	}, [refetchSession, utils.project.all, utils.user.get]);

	const onSessionCleared = useCallback(async () => {
		await flushClientState({ clearSession: true });
	}, [flushClientState]);

	const {
		address,
		chainId,
		connectorName,
		busy,
		signInBusy,
		errorMessage,
		uiState,
		isConnected,
		handleConnect,
		handleSwitchNetwork,
		handleRetry,
		runAuthenticate,
	} = useWalletAuthentication({
		autoSignInOnConnect: false,
		redirectPath: null,
		clearSessionOnWalletChange: true,
		signInOnWalletChange: true,
		onAuthenticated,
		onSessionCleared,
	});

	const [open, setOpen] = useState(false);

	useEffect(() => {
		if (uiState === "authenticated") {
			void refetchSession();
			setOpen(false);
		}
	}, [refetchSession, uiState]);

	const runSignIn = useCallback(async () => {
		if (uiState === "unsupported_network") {
			await handleSwitchNetwork();
			return;
		}
		if (
			uiState === "signature_rejected" ||
			uiState === "verification_failed"
		) {
			await handleRetry();
			return;
		}
		await runAuthenticate();
	}, [handleRetry, handleSwitchNetwork, runAuthenticate, uiState]);

	const needsTapehostSignIn =
		syncState === "wallet_only" || syncState === "mismatch";

	const showConnectButton =
		syncState === "signed_out" || syncState === "session_only";

	const showSignInRequiredPill =
		needsTapehostSignIn && Boolean(address) && !signInBusy;

	const handleSwitchWallet = useCallback(async () => {
		setOpen(false);
		try {
			await authClient.signOut().catch(() => undefined);
			await flushClientState({ clearSession: true });
			await refetchSession();
			await disconnectAsync();
			openWalletModal();
		} catch {
			toast.error("Could not open wallet picker.");
		}
	}, [disconnectAsync, flushClientState, openWalletModal, refetchSession]);

	const handleDisconnectWallet = useCallback(async () => {
		setOpen(false);
		await exitWalletSession();
	}, [exitWalletSession]);

	if (showConnectButton) {
		return (
			<Button
				type="button"
				size="sm"
				className="h-9 rounded-full px-4"
				onClick={() => void handleConnect()}
				isLoading={busy || uiState === "connecting"}
			>
				<Wallet className="size-4" />
				Connect
			</Button>
		);
	}

	if (!isConnected || !address) {
		return (
			<Button
				type="button"
				size="sm"
				className="h-9 rounded-full px-4"
				onClick={() => void handleConnect()}
				isLoading={busy || uiState === "connecting"}
			>
				<Wallet className="size-4" />
				Connect
			</Button>
		);
	}

	const displayAddress = address;

	return (
		<div className="relative overflow-visible">
			{showSignInRequiredPill ? (
				<button
					type="button"
					disabled={signInBusy}
					onClick={(event) => {
						event.stopPropagation();
						void runSignIn();
					}}
					className="absolute -right-1 -top-2.5 z-20 rounded-full border border-amber-400/80 bg-amber-400 px-2 py-px text-[9px] font-bold uppercase leading-tight tracking-wide text-amber-950 shadow-sm ring-2 ring-background transition hover:border-amber-500 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
					aria-label="Sign in with connected wallet"
				>
					Sign in required
				</button>
			) : null}
			<DropdownMenu open={open} onOpenChange={setOpen}>
				<DropdownMenuTrigger asChild>
					<Button
						id={menuId}
						type="button"
						variant="outline"
						size="sm"
						disabled={signInBusy}
						className={cn(
							"relative h-9 max-w-[14rem] gap-2 rounded-full border bg-card/80 px-2.5 pl-2 font-mono text-xs shadow-sm backdrop-blur-sm",
						)}
						aria-label={
							showSignInRequiredPill
								? "Wallet connected — sign in required"
								: "Wallet menu"
						}
					>
						<AddressBlob
							address={displayAddress}
							className="size-6 shrink-0"
						/>
						<span className="min-w-0 truncate font-semibold">
							{shortenWalletAddress(displayAddress)}
						</span>
						<ChevronDown className="size-3.5 shrink-0 opacity-60" />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="w-72 rounded-xl p-0">
					<div className="space-y-1 border-b bg-muted/30 px-4 py-3">
						<p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
							Wallet
						</p>
						<div className="pt-1">
							<ExplorerAddress address={displayAddress} chainId={chainId} />
						</div>
						<p className="text-[10px] text-muted-foreground">
							{connectorName ?? "Wallet"}
							{chainId ? ` · ${chainIdToName(chainId)}` : ""}
						</p>
						{needsTapehostSignIn ? (
							<p className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
								{syncState === "mismatch"
									? "This wallet is not signed in to Tapehost"
									: "Sign in to load your Tapehost account"}
							</p>
						) : null}
					</div>
					{errorMessage ? (
						<p className="border-b border-amber-500/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-200">
							{errorMessage}
						</p>
					) : null}
					<div className="p-1">
						{needsTapehostSignIn ? (
							<DropdownMenuItem
								className="cursor-pointer font-medium text-amber-800 focus:text-amber-900 dark:text-amber-200"
								onClick={() => void runSignIn()}
								disabled={signInBusy}
							>
								{signInBusy ? "Signing in…" : "Sign in"}
							</DropdownMenuItem>
						) : null}
						{needsTapehostSignIn ? <DropdownMenuSeparator /> : null}
						<DropdownMenuItem
							className="cursor-pointer"
							onClick={() => {
								copy(displayAddress);
								toast.success("Address copied");
							}}
						>
							Copy address
						</DropdownMenuItem>
						<DropdownMenuItem
							className="cursor-pointer"
							onClick={() => void handleSwitchWallet()}
						>
							Switch wallet
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem
							variant="destructive"
							className="cursor-pointer"
							onClick={() => void handleDisconnectWallet()}
						>
							Disconnect wallet
						</DropdownMenuItem>
					</div>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
};