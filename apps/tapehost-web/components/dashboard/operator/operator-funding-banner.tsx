import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatOkbBalanceWei } from "@/lib/operator-wallet/balance-display";
import type { RouterOutputs } from "@/utils/api";

type BalanceSnapshot = NonNullable<RouterOutputs["operatorWallet"]["balance"]>;

type Props = {
	snapshot: BalanceSnapshot;
	onRefresh: () => void;
	refreshing: boolean;
};

export const OperatorFundingBanner = ({
	snapshot,
	onRefresh,
	refreshing,
}: Props) => {
	if (snapshot.status === "unavailable") {
		return (
			<div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm">
				<p className="flex items-center gap-2 text-amber-950 dark:text-amber-100">
					<AlertTriangle className="size-4 shrink-0" />
					Publishing wallet balance could not be loaded. Check your connection
					and refresh.
				</p>
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={refreshing}
					onClick={onRefresh}
				>
					<RefreshCw className="mr-1 size-3.5" />
					Retry
				</Button>
			</div>
		);
	}

	if (snapshot.isLowBalance !== true) {
		return null;
	}

	const balance =
		snapshot.balanceWei != null
			? formatOkbBalanceWei(snapshot.balanceWei)
			: "—";

	return (
		<div className="flex flex-wrap items-center justify-between gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-sm">
			<p className="text-destructive">
				Low {snapshot.nativeSymbol} balance ({balance} {snapshot.nativeSymbol}).
				Fund your publishing wallet on {snapshot.networkName} before deploying.
			</p>
			<div className="flex gap-2">
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={refreshing}
					onClick={onRefresh}
				>
					Refresh
				</Button>
				<Button type="button" size="sm" variant="secondary" asChild>
					<Link href="/operator">Fund wallet</Link>
				</Button>
			</div>
		</div>
	);
};