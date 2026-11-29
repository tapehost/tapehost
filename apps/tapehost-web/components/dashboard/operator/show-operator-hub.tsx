import copy from "copy-to-clipboard";
import { formatDistanceToNow } from "date-fns";
import { Copy, Loader2, RefreshCw, Shield, Wallet } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { parseEther } from "viem";
import { useAccount, useSendTransaction, useSwitchChain } from "wagmi";
import { ExplorerAddress } from "@/components/wallet/explorer-address";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatOkbBalanceWei } from "@/lib/operator-wallet/balance-display";
import { useEvmWalletConnect } from "@/lib/wagmi/use-evm-wallet-connect";
import { api } from "@/utils/api";
import { OperatorAddressQr } from "./operator-address-qr";

export const ShowOperatorHub = () => {
	const { chainId: walletChainId, isConnected } = useAccount();
	const { openWalletModal } = useEvmWalletConnect();
	const { sendTransactionAsync } = useSendTransaction();
	const { switchChainAsync } = useSwitchChain();
	const [topUpAmount, setTopUpAmount] = useState("0.05");
	const [topUpBusy, setTopUpBusy] = useState(false);

	const { data: wallet, isLoading: walletLoading } = api.operatorWallet.get.useQuery(
		undefined,
		{ staleTime: 30_000 },
	);

	const {
		data: balances,
		isLoading: balanceLoading,
		refetch: refetchBalance,
		isFetching: balanceFetching,
	} = api.operatorWallet.balances.useQuery(undefined, {
		enabled: !!wallet,
		refetchOnWindowFocus: true,
	});
	const balance = balances?.snapshots?.[0] ?? null;

	const onRefreshBalance = async () => {
		await refetchBalance();
		toast.success("Balance updated from chain");
	};

	const onTopUp = async () => {
		if (!wallet) return;
		if (!isConnected) {
			await openWalletModal();
			return;
		}
		let amountWei: bigint;
		try {
			amountWei = parseEther(topUpAmount.trim() || "0");
		} catch {
			toast.error("Enter a valid OKB amount");
			return;
		}
		if (amountWei <= 0n) {
			toast.error("Amount must be greater than zero");
			return;
		}
		setTopUpBusy(true);
		try {
			if (walletChainId !== wallet.chainId) {
				await switchChainAsync({ chainId: wallet.chainId });
			}
			const hash = await sendTransactionAsync({
				to: wallet.operatorAddress as `0x${string}`,
				value: amountWei,
				chainId: wallet.chainId,
			});
			toast.success("Top-up submitted", {
				description: `Tx ${hash.slice(0, 18)}… — wait for confirmation, then refresh balance.`,
			});
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Top-up failed";
			toast.error(msg);
		} finally {
			setTopUpBusy(false);
		}
	};

	const onCopyAddress = () => {
		if (!wallet?.operatorAddress) return;
		copy(wallet.operatorAddress);
		toast.success("Operator address copied");
	};

	if (walletLoading) {
		return (
			<div className="flex min-h-[40vh] items-center justify-center">
				<Loader2 className="size-6 animate-spin text-muted-foreground" />
			</div>
		);
	}

	return (
		<div className="flex w-full max-w-3xl flex-col gap-6">
			<div className="space-y-1">
				<h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
					<Shield className="size-6" />
					Operator
				</h1>
				<p className="text-sm text-muted-foreground">
					Your publishing wallet is created automatically at sign-in. Send OKB to
					fund deployments on {balance?.networkName ?? "your publishing network"}.
				</p>
			</div>

			<Card>
				<CardHeader>
					<CardTitle className="flex items-center gap-2 text-lg">
						<Wallet className="size-5" />
						Operator wallet
					</CardTitle>
					<CardDescription>
						{balance
							? `${balance.networkName} (chain ID ${balance.chainId}) · gas: ${balance.nativeSymbol}`
							: "Loading network…"}
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					{!wallet ? (
						<Alert>
							<AlertTitle>Operator unavailable</AlertTitle>
							<AlertDescription>
								Your publishing wallet is not active. Reload the dashboard or
								contact support if this persists.
							</AlertDescription>
						</Alert>
					) : (
						<>
							<div className="flex flex-col gap-4 sm:flex-row sm:items-start">
								<OperatorAddressQr address={wallet.operatorAddress} />
								<div className="flex flex-1 flex-col gap-2">
									<div className="flex flex-wrap items-center gap-2">
										<span className="text-sm font-medium">Address</span>
										<ExplorerAddress
											address={wallet.operatorAddress}
											chainId={wallet.chainId}
										/>
										<Button
											type="button"
											variant="outline"
											size="icon"
											className="size-8"
											onClick={onCopyAddress}
										>
											<Copy className="size-4" />
										</Button>
									</div>
									<div className="flex flex-col gap-3">
										{(balances?.snapshots ?? []).map((snap) => (
											<div
												key={snap.networkProfile ?? snap.networkName}
												className="flex flex-wrap items-end justify-between gap-4 rounded-lg border bg-muted/30 p-4"
											>
												<div>
													<p className="text-sm text-muted-foreground">
														{snap.networkName}
													</p>
													<p className="text-xl font-semibold tabular-nums">
														{balanceLoading && !snap.balanceWei ? (
															<span className="text-muted-foreground">…</span>
														) : snap.status === "unavailable" ? (
															<span className="text-muted-foreground text-base">
																Unavailable
															</span>
														) : snap.balanceWei != null ? (
															`${formatOkbBalanceWei(snap.balanceWei)} ${snap.nativeSymbol}`
														) : (
															"—"
														)}
													</p>
													{snap.networkProfile === "operator-mainnet-fork" ? (
														<p className="text-xs text-muted-foreground mt-1">
															Fund on your local Anvil fork (same address).
														</p>
													) : null}
													{snap.checkedAt ? (
														<p className="text-xs text-muted-foreground mt-1">
															Last checked{" "}
															{formatDistanceToNow(new Date(snap.checkedAt), {
																addSuffix: true,
															})}
														</p>
													) : null}
												</div>
											</div>
										))}
										<Button
											type="button"
											variant="outline"
											size="sm"
											className="w-fit"
											disabled={balanceFetching}
											onClick={onRefreshBalance}
										>
											{balanceFetching ? (
												<Loader2 className="mr-2 size-4 animate-spin" />
											) : (
												<RefreshCw className="mr-2 size-4" />
											)}
											Refresh balances
										</Button>
									</div>
								</div>
							</div>
							{balance?.status === "ok" && balance.isLowBalance ? (
								<Alert variant="destructive">
									<AlertTitle>Low gas balance</AlertTitle>
									<AlertDescription>
										Add OKB on {balance.networkName} so publishes do not fail
										mid-flight.
									</AlertDescription>
								</Alert>
							) : null}
							<div className="space-y-3 border-t pt-4">
								<p className="text-sm font-medium">Top up from your wallet</p>
								<p className="text-xs text-muted-foreground">
									After sending OKB, use Refresh to load the confirmed balance.
									Pending transfers are not shown as funds until confirmed.
								</p>
								<div className="flex flex-wrap items-end gap-3 max-w-md">
									<div className="grid flex-1 gap-2">
										<Label htmlFor="operator-topup-amount">Amount (OKB)</Label>
										<Input
											id="operator-topup-amount"
											type="text"
											inputMode="decimal"
											value={topUpAmount}
											onChange={(e) => setTopUpAmount(e.target.value)}
											disabled={topUpBusy}
										/>
									</div>
									<Button
										type="button"
										disabled={topUpBusy}
										onClick={onTopUp}
									>
										{topUpBusy ? (
											<Loader2 className="mr-2 size-4 animate-spin" />
										) : null}
										Send OKB
									</Button>
								</div>
							</div>
						</>
					)}
				</CardContent>
			</Card>
		</div>
	);
};