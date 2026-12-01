import copy from "copy-to-clipboard";
import { formatDistanceToNow } from "date-fns";
import { ArrowUpRight, Copy, Loader2, RefreshCw, Shield, Wallet } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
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
import { formatOkbBalanceWei } from "@/lib/operator-wallet/balance-display";
import {
	canManageOrgOperatorWallet,
	isOperatorBalanceTransferable,
} from "@/lib/operator-wallet/transfer-eligibility";
import { useProtectedTapehostUser } from "@/src/hooks/use-protected-tapehost-user";
import { useWalletTapehostSync } from "@/src/providers/wallet-tapehost-sync-provider";
import { api } from "@/utils/api";
import { OperatorAddressQr } from "./operator-address-qr";
import { OperatorTransferModal } from "./operator-transfer-modal";

export const ShowOperatorHub = () => {
	const { canFetchUserData } = useWalletTapehostSync();
	const { data: member } = useProtectedTapehostUser();
	const { data: activeOrganization } = api.organization.active.useQuery(undefined, {
		enabled: canFetchUserData,
	});
	const { data: isServerless } = api.settings.isServerless.useQuery();
	const [transferOpen, setTransferOpen] = useState(false);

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
	const canManageOperatorWallet = canManageOrgOperatorWallet({
		isServerless: isServerless === true,
		organizationOwnerId: activeOrganization?.ownerId,
		currentUserId: member?.user?.id,
	});
	const canTransferFunds =
		canManageOperatorWallet &&
		wallet?.status === "active" &&
		!balanceLoading &&
		(balances?.snapshots ?? []).some(isOperatorBalanceTransferable);

	const onRefreshBalance = async () => {
		await refetchBalance();
		toast.success("Balance updated from chain");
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
										<div className="flex flex-wrap gap-2">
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
											{canTransferFunds ? (
												<Button
													type="button"
													variant="outline"
													size="sm"
													className="w-fit"
													onClick={() => setTransferOpen(true)}
												>
													<ArrowUpRight className="mr-2 size-4" />
													Transfer funds
												</Button>
											) : null}
										</div>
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
						</>
					)}
				</CardContent>
			</Card>
			{wallet && canTransferFunds ? (
				<OperatorTransferModal
					open={transferOpen}
					onOpenChange={setTransferOpen}
					operatorAddress={wallet.operatorAddress}
					snapshots={balances?.snapshots ?? []}
					onTransferred={onRefreshBalance}
				/>
			) : null}
		</div>
	);
};