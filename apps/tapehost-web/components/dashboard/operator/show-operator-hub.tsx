import copy from "copy-to-clipboard";
import { ArrowUpRight, Copy, Loader2, RefreshCw, Shield } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ExplorerAddress } from "@/components/wallet/explorer-address";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { deploymentNetworkBadge } from "@/lib/deployment-network-display";
import { formatOkbBalanceWei } from "@/lib/operator-wallet/balance-display";
import { cn } from "@/lib/utils";
import {
	canManageOrgOperatorWallet,
	isOperatorBalanceTransferable,
} from "@/lib/operator-wallet/transfer-eligibility";
import { useProtectedTapehostUser } from "@/src/hooks/use-protected-tapehost-user";
import { useWalletTapehostSync } from "@/src/providers/wallet-tapehost-sync-provider";
import { api } from "@/utils/api";
import { OperatorHubSkeleton } from "@/components/shared/dashboard-skeletons";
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
	const snapshots = balances?.snapshots ?? [];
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
		return <OperatorHubSkeleton />;
	}

	return (
		<div className="flex w-full max-w-3xl flex-col gap-6">
			<div className="space-y-1">
				<h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
					<Shield className="size-6" />
					Operator
				</h1>
				<p className="text-sm text-muted-foreground">
					Send OKB to fund deployments on{" "}
					{snapshots[0]?.networkName ?? "your publishing network"}.
				</p>
			</div>

			<Card>
				<CardContent className="space-y-4 pt-6">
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
								<div className="flex min-w-0 flex-1 flex-col gap-2">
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
									<div
										className={cn(
											"grid gap-3",
											snapshots.length > 1 && "sm:grid-cols-2",
										)}
									>
										{snapshots.map((snap) => {
											const isMainnet =
												snap.networkProfile === "operator-mainnet-196";
											const networkBadge = deploymentNetworkBadge(
												snap.networkProfile,
											);
											return (
												<div
													key={snap.networkProfile ?? snap.networkName}
													className={cn(
														"min-w-0 overflow-hidden rounded-lg border p-4",
														isMainnet
															? "border-amber-500/35 bg-amber-500/5"
															: "border-sky-500/25 bg-sky-500/5",
													)}
												>
													<div className="flex items-start justify-between gap-2">
														<div className="min-w-0 space-y-0.5">
															<p className="text-sm font-medium leading-tight">
																{snap.networkName}
															</p>
															<p className="text-xs text-muted-foreground">
																Chain {snap.chainId} · {snap.nativeSymbol}
															</p>
														</div>
														<Badge
															variant={isMainnet ? "orange" : "blue"}
															className="shrink-0"
														>
															{networkBadge}
														</Badge>
													</div>
													<div className="mt-3 flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
														{balanceLoading && !snap.balanceWei ? (
															<span className="text-lg font-semibold text-muted-foreground">
																…
															</span>
														) : snap.status === "unavailable" ? (
															<span className="text-base font-normal text-muted-foreground">
																Unavailable
															</span>
														) : snap.balanceWei != null ? (
															<>
																<span className="min-w-0 break-all text-lg font-semibold leading-tight tabular-nums">
																	{formatOkbBalanceWei(snap.balanceWei)}
																</span>
																<span className="shrink-0 text-sm font-medium text-muted-foreground">
																	{snap.nativeSymbol}
																</span>
															</>
														) : (
															<span className="text-lg font-semibold">—</span>
														)}
													</div>
												</div>
											);
										})}
									</div>
									<div className="flex flex-row items-center gap-2">
										<Button
											type="button"
											variant="outline"
											size="sm"
											disabled={balanceFetching}
											onClick={onRefreshBalance}
										>
											{balanceFetching ? (
												<Loader2 className="size-4 animate-spin" />
											) : (
												<RefreshCw className="size-4" />
											)}
											Refresh
										</Button>
										{canTransferFunds ? (
											<Button
												type="button"
												variant="outline"
												size="sm"
												onClick={() => setTransferOpen(true)}
											>
												<ArrowUpRight className="size-4" />
												Transfer
											</Button>
										) : null}
									</div>
								</div>
							</div>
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