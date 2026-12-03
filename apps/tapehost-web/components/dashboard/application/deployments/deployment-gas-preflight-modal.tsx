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
	onProceedAnyway,
	onTopUp,
}: Props) => {
	const estimate = preflight?.estimate;
	const balance = preflight?.balance;
	const symbol = estimate?.nativeSymbol ?? "OKB";
	const belowMinimum = preflight?.warnBelowMinimum === true;

	const title = belowMinimum
		? "Your publishing wallet may not have enough funds"
		: "Your publishing wallet may not have enough funds";

	const body = belowMinimum
		? "Your current balance is below the estimated minimum cost for this deployment. Publishing will likely fail before all transactions complete."
		: "Your current balance is below the recommended amount for this deployment. Publishing involves multiple blockchain transactions. Your balance could run out after some transactions succeed, leaving your deployment incomplete and consuming the gas already spent.";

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
						<div className="flex justify-between gap-4">
							<dt className="text-muted-foreground">
								Estimated minimum total
							</dt>
							<dd className="font-medium tabular-nums text-right">
								{weiLabel(estimate?.estimatedMinCostWei, symbol)}
							</dd>
						</div>
						<div className="flex justify-between gap-4">
							<dt className="text-muted-foreground">Recommended operator balance</dt>
							<dd className="font-medium tabular-nums text-right">
								{weiLabel(estimate?.recommendedBalanceWei, symbol)}
							</dd>
						</div>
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
						<div className="flex justify-between gap-4">
							<dt className="text-muted-foreground">Expected transactions</dt>
							<dd className="font-medium tabular-nums text-right">
								{estimate?.transactionCount ?? "—"}
							</dd>
						</div>
						<div className="flex justify-between gap-4">
							<dt className="text-muted-foreground">Network</dt>
							<dd className="text-right">
								{estimate?.networkName ?? "—"}
								{estimate?.chainId != null ? ` (${estimate.chainId})` : null}
							</dd>
						</div>
					</dl>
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
					<Button
						variant="destructive"
						onClick={onProceedAnyway}
						disabled={
							loading || !preflight || preflight.estimate.status !== "ok"
						}
					>
						Proceed anyway
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};