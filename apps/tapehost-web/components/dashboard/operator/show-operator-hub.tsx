import copy from "copy-to-clipboard";
import { ArrowUpRight, Copy, Loader2, RefreshCw, Shield } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ExplorerAddress } from "@/components/wallet/explorer-address";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatOkbBalanceWei } from "@/lib/operator-wallet/balance-display";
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
					{balance?.networkName ?? "your publishing network"}.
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
												className="rounded-lg border bg-muted/30 p-4"
											>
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
											</div>
										))}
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