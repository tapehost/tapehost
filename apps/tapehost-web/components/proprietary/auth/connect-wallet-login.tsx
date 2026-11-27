import { Wallet } from "lucide-react";
import { AlertBlock } from "@/components/shared/alert-block";
import { Button } from "@/components/ui/button";
import { useWalletAuthentication } from "@/src/hooks/use-wallet-authentication";
import { shortenWalletAddress } from "@/lib/wallet-auth/wallet-login-state";

const statusLabel: Record<string, string> = {
	disconnected: "Connect an EVM wallet to sign in.",
	connecting: "Opening your wallet…",
	unsupported_network: "Your wallet is on an unsupported network.",
	awaiting_signature: "Preparing sign-in message…",
	signing: "Approve the signature in your wallet.",
	verifying: "Verifying signature with Tapehost…",
	authenticated: "Signed in. Redirecting…",
	redirecting: "Taking you to your dashboard…",
	signature_rejected: "You declined the signature request.",
	verification_failed: "We could not verify your wallet signature.",
	wallet_unavailable: "No compatible wallet was found.",
};

type ConnectWalletLoginProps = {
	redirectPath?: string;
	onAuthenticated?: () => void | Promise<void>;
};

export const ConnectWalletLogin = ({
	redirectPath = "/home",
	onAuthenticated,
}: ConnectWalletLoginProps = {}) => {
	const {
		uiState,
		errorMessage,
		address,
		connectorName,
		preferredChainName,
		preferredChainId,
		busy,
		handleConnect,
		handleSwitchNetwork,
		handleRetry,
		handleDisconnect,
		isConnected,
	} = useWalletAuthentication({
		redirectPath,
		onAuthenticated,
	});

	const helper = statusLabel[uiState] ?? statusLabel.disconnected;

	return (
		<div className="flex w-full flex-col gap-4">
			<p className="text-sm text-muted-foreground">{helper}</p>

			{errorMessage && (
				<AlertBlock type="error">
					<span>{errorMessage}</span>
				</AlertBlock>
			)}

			{isConnected && address ? (
				<p className="text-center text-sm text-muted-foreground">
					{connectorName ? `${connectorName} · ` : null}
					<span className="font-mono">{shortenWalletAddress(address)}</span>
				</p>
			) : null}

			{uiState === "unsupported_network" ? (
				<Button
					type="button"
					className="w-full"
					onClick={handleSwitchNetwork}
					isLoading={busy}
				>
					Switch to {preferredChainName} ({preferredChainId})
				</Button>
			) : (
				<Button
					type="button"
					className="w-full"
					onClick={handleConnect}
					isLoading={busy && uiState !== "signature_rejected"}
					disabled={uiState === "authenticated" || uiState === "redirecting"}
				>
					<Wallet className="size-4" />
					{uiState === "signature_rejected" || uiState === "verification_failed"
						? "Try again"
						: "Connect Wallet"}
				</Button>
			)}

			{(uiState === "signature_rejected" ||
				uiState === "verification_failed") && (
				<Button
					type="button"
					variant="outline"
					className="w-full"
					onClick={handleRetry}
					isLoading={busy}
				>
					Sign in again
				</Button>
			)}

			{isConnected ? (
				<Button
					type="button"
					variant="ghost"
					className="w-full"
					onClick={handleDisconnect}
					disabled={busy}
				>
					Disconnect wallet
				</Button>
			) : null}
		</div>
	);
};