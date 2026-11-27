import { Loader2 } from "lucide-react";
import { useRouter } from "next/router";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import {
	useAccount,
	useSignMessage,
	useSwitchChain,
} from "wagmi";
import { useEvmWalletConnect } from "@/lib/wagmi/use-evm-wallet-connect";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { isWalletSyntheticEmail } from "@/lib/wallet-auth/synthetic-email";
import {
	getDefaultWalletAuthChainId,
	getSupportedWalletAuthChainIds,
	chainIdToName,
} from "@/lib/wallet-auth/supported-chains";
import {
	WalletAuthApiError,
	requestWalletDeleteChallenge,
	verifyWalletAccountDeletion,
} from "@/lib/wallet-auth/wallet-auth-api";
import {
	isSupportedAuthChain,
	isUserRejectedSignError,
	shortenWalletAddress,
} from "@/lib/wallet-auth/wallet-login-state";
import { useProtectedTapehostUser } from "@/src/hooks/use-protected-tapehost-user";
import { useWalletTapehostSync } from "@/src/providers/wallet-tapehost-sync-provider";
import { useWalletAuthEnabled } from "@/src/hooks/use-wallet-auth-enabled";
import { api } from "@/utils/api";

const errorMessage = (error: unknown, fallback: string) =>
	error instanceof Error ? error.message : fallback;

const afterSignOutPath = (walletAuthEnabled: boolean) =>
	walletAuthEnabled ? "/home" : "/";

export const DeleteAccount = () => {
	const router = useRouter();
	const walletAuthEnabled = useWalletAuthEnabled();
	const [open, setOpen] = useState(false);
	const [step, setStep] = useState<"request" | "confirm">("request");
	const [password, setPassword] = useState("");
	const [code, setCode] = useState("");
	const [expiresInMinutes, setExpiresInMinutes] = useState(10);
	const [walletBusy, setWalletBusy] = useState(false);
	const { canFetchUserData } = useWalletTapehostSync();
	const { data, isPending: profilePending } = useProtectedTapehostUser();
	const { data: hasPassword, isPending: hasPasswordPending } =
		api.user.hasPassword.useQuery(undefined, {
			enabled: canFetchUserData && Boolean(data),
		});
	const { data: linkStatus } = api.user.walletLinkStatus.useQuery(undefined, {
		enabled: walletAuthEnabled && canFetchUserData,
	});
	const requestCode = api.user.requestAccountDeletionCode.useMutation();
	const deleteAccount = api.user.deleteAccount.useMutation();

	const email = data?.user?.email ?? "";
	const deliverableEmail = email && !isWalletSyntheticEmail(email);
	const primaryWallet = linkStatus?.primaryWalletAddress;
	const useWalletDeletion = walletAuthEnabled && !deliverableEmail && !!primaryWallet;

	const { address, chainId, isConnected } = useAccount();
	const { openWalletModal } = useEvmWalletConnect();
	const { switchChainAsync } = useSwitchChain();
	const { signMessageAsync } = useSignMessage();
	const preferredChainId = getDefaultWalletAuthChainId();
	const allowedChainIds = getSupportedWalletAuthChainIds();

	const isBusy =
		requestCode.isPending || deleteAccount.isPending || walletBusy;

	if (profilePending && !data) {
		return null;
	}
	if (data?.role !== "owner") {
		return null;
	}

	const reset = () => {
		setStep("request");
		setPassword("");
		setCode("");
	};

	const handleRequestCode = async () => {
		try {
			const result = await requestCode.mutateAsync(
				hasPassword ? { password } : {},
			);
			setExpiresInMinutes(result.expiresInMinutes);
			setCode("");
			setStep("confirm");
			toast.success(`We sent a confirmation code to ${email}`);
		} catch (error) {
			toast.error(errorMessage(error, "Error sending the confirmation code"));
		}
	};

	const handleDelete = async () => {
		try {
			await deleteAccount.mutateAsync({ code });
			toast.success("Your account has been deleted");
			await authClient.signOut().catch(() => undefined);
			router.push(afterSignOutPath(walletAuthEnabled));
		} catch (error) {
			toast.error(errorMessage(error, "Error deleting account"));
		}
	};

	const handleWalletDelete = useCallback(async () => {
		if (!primaryWallet) return;
		setWalletBusy(true);
		try {
			if (!isConnected || !address) {
				await openWalletModal();
			}

			const activeAddress = address;
			const activeChainId = chainId;
			if (!activeAddress || activeChainId === undefined) {
				toast.message(
					"Choose a wallet in the dialog, then try again.",
				);
				return;
			}
			if (
				activeAddress.toLowerCase() !== primaryWallet.toLowerCase()
			) {
				throw new Error(
					`Connect the wallet ${shortenWalletAddress(primaryWallet)} linked to this account.`,
				);
			}
			if (!isSupportedAuthChain(activeChainId, allowedChainIds)) {
				await switchChainAsync({ chainId: preferredChainId });
				toast.message(
					`Switched to ${chainIdToName(preferredChainId)}. Try again.`,
				);
				return;
			}

			const challenge = await requestWalletDeleteChallenge(
				activeAddress,
				activeChainId,
			);
			const signature = await signMessageAsync({ message: challenge.message });
			await verifyWalletAccountDeletion({
				challengeId: challenge.challengeId,
				message: challenge.message,
				signature,
			});
			toast.success("Your account has been deleted");
			await authClient.signOut().catch(() => undefined);
			router.push(afterSignOutPath(walletAuthEnabled));
		} catch (error) {
			if (isUserRejectedSignError(error)) {
				toast.message("Deletion cancelled");
			} else if (error instanceof WalletAuthApiError) {
				toast.error(error.message);
			} else {
				toast.error(errorMessage(error, "Error deleting account"));
			}
		} finally {
			setWalletBusy(false);
		}
	}, [
		address,
		allowedChainIds,
		chainId,
		openWalletModal,
		isConnected,
		preferredChainId,
		primaryWallet,
		router,
		signMessageAsync,
		switchChainAsync,
		walletAuthEnabled,
	]);

	const deleteButtonDisabled = !deliverableEmail && !useWalletDeletion;

	return (
		<div className="overflow-hidden rounded-lg border border-red-900/50 bg-card text-card-foreground">
			<div className="p-6">
				<h3 className="text-sm font-medium leading-none">Delete Account</h3>
				<p className="mt-3 max-w-2xl text-sm text-muted-foreground">
					Permanently remove your Personal Account and all of its contents from
					the Tapehost platform. This action is not reversible, so please continue
					with caution.
				</p>
			</div>
			<div className="flex items-center justify-end border-t border-red-950/60 bg-red-950/25 px-6 py-4">
				<AlertDialog
					open={open}
					onOpenChange={(next) => {
						setOpen(next);
						if (!next) reset();
					}}
				>
					<AlertDialogTrigger asChild>
						<Button
							type="button"
							disabled={deleteButtonDisabled || hasPasswordPending}
							className="bg-red-600 text-white hover:bg-red-700 disabled:bg-red-600/40 disabled:text-white/70"
						>
							Delete Personal Account
						</Button>
					</AlertDialogTrigger>
						<AlertDialogContent>
							<AlertDialogHeader>
								<AlertDialogTitle>Delete your account?</AlertDialogTitle>
								<AlertDialogDescription>
									{useWalletDeletion
										? `This permanently deletes your account and every organization you own. Sign with ${shortenWalletAddress(primaryWallet)} to confirm.`
										: step === "request"
											? `This will permanently delete your account and every organization you own. We will send a confirmation code to ${email}.`
											: `Enter the ${expiresInMinutes}-minute code we sent to ${email} to confirm the deletion.`}
								</AlertDialogDescription>
							</AlertDialogHeader>
							{!useWalletDeletion && (
								<div className="flex flex-col gap-2">
									{step === "request" && hasPassword && (
										<>
											<Label htmlFor="delete-account-password">Password</Label>
											<Input
												id="delete-account-password"
												type="password"
												autoComplete="current-password"
												placeholder="Enter your password"
												value={password}
												onChange={(e) => setPassword(e.target.value)}
											/>
										</>
									)}
									{step === "confirm" && (
										<>
											<Label htmlFor="delete-account-code">
												Confirmation code
											</Label>
											<Input
												id="delete-account-code"
												inputMode="numeric"
												autoComplete="one-time-code"
												maxLength={6}
												placeholder="123456"
												value={code}
												onChange={(e) =>
													setCode(e.target.value.replace(/\D/g, ""))
												}
											/>
											<Button
												type="button"
												variant="link"
												size="sm"
												className="self-start px-0"
												disabled={isBusy}
												onClick={handleRequestCode}
											>
												Resend code
											</Button>
										</>
									)}
								</div>
							)}
							<AlertDialogFooter>
								<AlertDialogCancel disabled={isBusy}>Cancel</AlertDialogCancel>
								{useWalletDeletion ? (
									<Button
										type="button"
										variant="destructive"
										disabled={isBusy}
										onClick={() => void handleWalletDelete()}
									>
										{walletBusy && (
											<Loader2 className="size-4 animate-spin" />
										)}
										Sign to delete account
									</Button>
								) : step === "request" ? (
									<Button
										type="button"
										variant="destructive"
										disabled={isBusy || (hasPassword && password.length === 0)}
										onClick={handleRequestCode}
									>
										{requestCode.isPending && (
											<Loader2 className="size-4 animate-spin" />
										)}
										Send confirmation code
									</Button>
								) : (
									<Button
										type="button"
										variant="destructive"
										disabled={isBusy || code.length !== 6}
										onClick={handleDelete}
									>
										{deleteAccount.isPending && (
											<Loader2 className="size-4 animate-spin" />
										)}
										Delete account
									</Button>
								)}
							</AlertDialogFooter>
						</AlertDialogContent>
				</AlertDialog>
			</div>
		</div>
	);
};