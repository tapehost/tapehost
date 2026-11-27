import copy from "copy-to-clipboard";
import { formatDistanceToNow } from "date-fns";
import { Copy, ExternalLink, Loader2, Wallet } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ExplorerAddress } from "@/components/wallet/explorer-address";
import { formatOkbBalanceWei } from "@/lib/operator-wallet/balance-display";
import type { RouterOutputs } from "@/utils/api";
import { OperatorAddressQr } from "./operator-address-qr";

type BalanceSnapshot = NonNullable<RouterOutputs["operatorWallet"]["balance"]>;

type Props = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	snapshot: BalanceSnapshot;
	onRemindLater: () => void;
	onRefreshBalance: () => Promise<void>;
	refreshing: boolean;
};

export const OperatorFundingModal = ({
	open,
	onOpenChange,
	snapshot,
	onRemindLater,
	onRefreshBalance,
	refreshing,
}: Props) => {
	const balanceLabel =
		snapshot.status === "ok" && snapshot.balanceWei != null
			? `${formatOkbBalanceWei(snapshot.balanceWei)} ${snapshot.nativeSymbol}`
			: "Unavailable";

	const onCopy = () => {
		copy(snapshot.operatorAddress);
		toast.success("Operator address copied");
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Your publishing wallet needs funding</DialogTitle>
					<DialogDescription>
						Your publishing wallet currently has a low OKB balance. Add OKB to
						this address to make sure your website deployments can complete
						successfully.
					</DialogDescription>
				</DialogHeader>

				<div className="flex flex-col gap-4">
					<div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
						<OperatorAddressQr address={snapshot.operatorAddress} />
						<div className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
							<p>
								<span className="text-muted-foreground">Address </span>
								<ExplorerAddress
									address={snapshot.operatorAddress}
									chainId={snapshot.chainId}
								/>
							</p>
							<p>
								<span className="text-muted-foreground">Balance </span>
								<span className="font-medium tabular-nums">{balanceLabel}</span>
							</p>
							<p>
								<span className="text-muted-foreground">Network </span>
								{snapshot.networkName} (chain ID {snapshot.chainId})
							</p>
							<p>
								<span className="text-muted-foreground">Gas token </span>
								{snapshot.nativeSymbol}
							</p>
							<p className="text-xs text-muted-foreground">
								Last checked{" "}
								{formatDistanceToNow(new Date(snapshot.checkedAt), {
									addSuffix: true,
								})}
							</p>
						</div>
					</div>

					<ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
						<li>Send native OKB to the operator address shown above.</li>
						<li>
							Use {snapshot.networkName} (chain ID {snapshot.chainId}) only.
						</li>
						<li>Do not send ERC-20 or other tokens to this address.</li>
						<li>
							Wait for your transfer to confirm on-chain before expecting an
							updated balance.
						</li>
					</ul>
				</div>

				<DialogFooter className="flex-col gap-2 sm:flex-col">
					<div className="flex flex-wrap gap-2">
						<Button type="button" variant="outline" onClick={onCopy}>
							<Copy className="mr-2 size-4" />
							Copy address
						</Button>
						<Button
							type="button"
							variant="outline"
							disabled={refreshing}
							onClick={() => void onRefreshBalance()}
						>
							{refreshing ? (
								<Loader2 className="mr-2 size-4 animate-spin" />
							) : null}
							Refresh balance
						</Button>
					</div>
					<div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
						<Button type="button" variant="ghost" onClick={onRemindLater}>
							Remind me later
						</Button>
						<Button type="button" asChild>
							<Link href="/operator" onClick={() => onOpenChange(false)}>
								<Wallet className="mr-2 size-4" />
								Fund wallet
								<ExternalLink className="ml-2 size-3.5 opacity-70" />
							</Link>
						</Button>
					</div>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};