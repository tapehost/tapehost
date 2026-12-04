import Link from "next/link";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatOkbBalanceWei } from "@/lib/operator-wallet/balance-display";
import type { RouterOutputs } from "@/utils/api";

type PreflightResult = RouterOutputs["deploymentGas"]["preflight"];

type Props = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	preflight: PreflightResult | null;
	loading: boolean;
	onConfirm: () => void;
	onProceedAnyway: () => void;
	onTopUp: () => void;
};

function weiLabel(wei: string | null | undefined, symbol: string): string {
	if (wei == null) {
		return "Unavailable";
	}
	return `${formatOkbBalanceWei(wei)} ${symbol}`;
}

export const DeploymentGasPreflightModal = ({
	open,
	onOpenChange,
	preflight,
	loading,
	onConfirm,
	onProceedAnyway,
	onTopUp,
}: Props) => {
	const estimate = preflight?.estimate;
	const balance = preflight?.balance;
	const symbol = estimate?.nativeSymbol ?? "OKB";
	const belowMinimum = preflight?.warnBelowMinimum === true;
	const belowRecommended = preflight?.warnRecommended === true;
	const fundedEnough = !belowMinimum && !belowRecommended;

	const title = fundedEnough
		? "Confirm deployment cost"
		: belowMinimum
			? "Insufficient operator balance"
			: "Balance below recommended";

	const body = fundedEnough
		? "Review the estimated cost for this deploy and your operator wallet balance, then continue or cancel."
		: belowMinimum
			? "Your balance is below the estimated minimum. The deploy will likely fail partway through after spending OKB on earlier transactions."
			: "Your balance is below the recommended amount. You may still deploy, but the wallet could run dry before all steps finish.";

	const breakdown = estimate?.nativeFeeBreakdown;
	const provisionWei = estimate?.nativeProvisionFeeWei;
	const showFirstDeployProvisionNote = Boolean(
		estimate?.status === "ok" &&
			provisionWei &&
			BigInt(provisionWei) > 0n &&
			breakdown,
	);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{title}</DialogTitle>
					<DialogDescription>{body}</DialogDescription>
				</DialogHeader>

				{estimate?.status === "unavailable" ? (
					<p className="text-sm text-muted-foreground">
						Gas cost estimate is unavailable right now. Refresh and try again
						before deploying.
					</p>
				) : preflight ? (
					<dl className="grid gap-2 text-sm">
						<div className="flex justify-between gap-4">
							<dt className="text-muted-foreground">Network</dt>
							<dd className="font-medium text-right">
								{estimate?.networkName ?? "—"}
								{estimate?.chainId != null ? ` (${estimate.chainId})` : null}
							</dd>
						</div>
						<div className="flex justify-between gap-4">
							<dt className="text-muted-foreground">Current operator balance</dt>
							<dd className="font-medium tabular-nums text-right">
								{balance?.status === "ok"
									? weiLabel(balance.balanceWei, symbol)
									: "Unavailable"}
							</dd>
						</div>
						{belowMinimum || belowRecommended ? (
							<div className="flex justify-between gap-4">
								<dt className="text-muted-foreground">Recommended balance</dt>
								<dd className="font-medium tabular-nums text-right">
									{weiLabel(estimate?.recommendedBalanceWei, symbol)}
								</dd>
							</div>
						) : null}
						{provisionWei && BigInt(provisionWei) > 0n && breakdown ? (
							<>
								<div className="flex justify-between gap-4">
									<dt className="text-muted-foreground">Transistor mint</dt>
									<dd className="font-medium tabular-nums text-right">
										{weiLabel(breakdown.transistorMintWei, symbol)}
									</dd>
								</div>
								<div className="flex justify-between gap-4">
									<dt className="text-muted-foreground">Tapeout fee</dt>
									<dd className="font-medium tabular-nums text-right">
										{weiLabel(breakdown.tapeoutFeeWei, symbol)}
									</dd>
								</div>
								<div className="flex justify-between gap-4">
									<dt className="text-muted-foreground">Container open fee</dt>
									<dd className="font-medium tabular-nums text-right">
										{weiLabel(breakdown.openFeeWei, symbol)}
									</dd>
								</div>
							</>
						) : null}
						<div className="flex justify-between gap-4">
							<dt className="text-muted-foreground">Estimated gas cost</dt>
							<dd className="font-medium tabular-nums text-right">
								{weiLabel(estimate?.estimatedGasCostWei, symbol)}
							</dd>
						</div>
						{estimate?.protocolFeeWei &&
						BigInt(estimate.protocolFeeWei) > 0n ? (
							<div className="flex justify-between gap-4">
								<dt className="text-muted-foreground">
									DomainBinding protocol fee
								</dt>
								<dd className="font-medium tabular-nums text-right">
									{weiLabel(estimate.protocolFeeWei, symbol)}
								</dd>
							</div>
						) : null}
						<div className="flex justify-between gap-4 border-t border-border pt-2">
							<dt className="text-muted-foreground font-medium">
								Estimated minimum total
							</dt>
							<dd className="font-semibold tabular-nums text-right">
								{weiLabel(estimate?.estimatedMinCostWei, symbol)}
							</dd>
						</div>
						{!fundedEnough ? (
							<div className="flex justify-between gap-4">
								<dt className="text-muted-foreground">Estimated shortfall</dt>
								<dd className="font-medium tabular-nums text-right">
									{weiLabel(
										belowMinimum
											? preflight.shortfallMinWei
											: preflight.shortfallWei,
										symbol,
									)}
								</dd>
							</div>
						) : null}
						<div className="flex justify-between gap-4">
							<dt className="text-muted-foreground">Expected transactions</dt>
							<dd className="font-medium tabular-nums text-right">
								{estimate?.transactionCount ?? "—"}
							</dd>
						</div>
					</dl>
				) : null}

				{showFirstDeployProvisionNote ? (
					<p className="text-sm text-muted-foreground">
						This estimate includes one-time on-chain provisioning. Subsequent
						deployments are normally a smaller charge.
					</p>
				) : null}

				<DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
					<Button variant="outline" asChild>
						<Link href="/operator" onClick={onTopUp}>
							Top up operator
						</Link>
					</Button>
					<Button
						variant="secondary"
						onClick={() => onOpenChange(false)}
						disabled={loading}
					>
						Cancel
					</Button>
					{fundedEnough ? (
						<Button
							onClick={onConfirm}
							isLoading={loading}
							disabled={
								loading || !preflight || preflight.estimate.status !== "ok"
							}
						>
							Continue deploy
						</Button>
					) : (
						<Button
							variant="destructive"
							onClick={onProceedAnyway}
							isLoading={loading}
							disabled={
								loading || !preflight || preflight.estimate.status !== "ok"
							}
						>
							Proceed anyway
						</Button>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};