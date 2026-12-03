import { Loader2, ArrowUpRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { isAddress, parseEther } from "viem";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { ExplorerAddress } from "@/components/wallet/explorer-address";
import { formatOkbBalanceWei } from "@/lib/operator-wallet/balance-display";
import {
	canUseLinkedWalletAsTransferRecipient,
	isOperatorBalanceTransferable,
	isWalletConnectSignInAccount,
} from "@/lib/operator-wallet/transfer-eligibility";
import { useWalletTapehostSync } from "@/src/providers/wallet-tapehost-sync-provider";
import type { RouterOutputs } from "@/utils/api";
import { api } from "@/utils/api";

type BalanceSnapshots = NonNullable<RouterOutputs["operatorWallet"]["balances"]>;
type Snapshot = BalanceSnapshots["snapshots"][number];

type Props = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	operatorAddress: string;
	snapshots: Snapshot[];
	onTransferred: () => Promise<void>;
};

export const OperatorTransferModal = ({
	open,
	onOpenChange,
	operatorAddress,
	snapshots,
	onTransferred,
}: Props) => {
	const { canFetchUserData } = useWalletTapehostSync();
	const { data: walletLinkStatus } = api.user.walletLinkStatus.useQuery(undefined, {
		enabled: canFetchUserData && open,
	});
	const [recipient, setRecipient] = useState("");
	const [amount, setAmount] = useState("");
	const [networkKey, setNetworkKey] = useState("");

	const transfer = api.operatorWallet.transfer.useMutation();

	const selectableNetworks = useMemo(
		() => snapshots.filter(isOperatorBalanceTransferable),
		[snapshots],
	);

	const linkedWalletAddress =
		walletLinkStatus?.primaryWalletAddress ??
		walletLinkStatus?.displayAddress ??
		null;
	const linkedWalletShortcut =
		isWalletConnectSignInAccount(walletLinkStatus) &&
		canUseLinkedWalletAsTransferRecipient(linkedWalletAddress, operatorAddress);

	const selectedSnapshot = useMemo(() => {
		if (selectableNetworks.length === 0) {
			return snapshots[0] ?? null;
		}
		const match = selectableNetworks.find(
			(s) => (s.networkProfile ?? s.networkName) === networkKey,
		);
		return match ?? selectableNetworks[0] ?? null;
	}, [networkKey, selectableNetworks, snapshots]);

	useEffect(() => {
		if (!open) {
			return;
		}
		const first = selectableNetworks[0];
		if (first) {
			setNetworkKey(first.networkProfile ?? first.networkName);
		}
		if (!recipient.trim() && linkedWalletShortcut && linkedWalletAddress) {
			setRecipient(linkedWalletAddress);
		}
	}, [
		open,
		selectableNetworks,
		linkedWalletAddress,
		recipient,
		linkedWalletShortcut,
	]);

	const onUseLinkedWallet = () => {
		if (!linkedWalletShortcut || !linkedWalletAddress) {
			return;
		}
		setRecipient(linkedWalletAddress);
	};

	const onSubmit = async () => {
		if (!selectedSnapshot) {
			toast.error("Select a network with an available balance");
			return;
		}
		if (!isAddress(recipient.trim())) {
			toast.error("Enter a valid recipient address");
			return;
		}
		let amountWei: bigint;
		try {
			amountWei = parseEther(amount.trim() || "0");
		} catch {
			toast.error("Enter a valid OKB amount");
			return;
		}
		if (amountWei <= 0n) {
			toast.error("Amount must be greater than zero");
			return;
		}

		try {
			const profile = selectedSnapshot.networkProfile;
			const result = await transfer.mutateAsync({
				to: recipient.trim(),
				amountWei: amountWei.toString(),
				...(profile ? { networkProfile: profile } : {}),
			});
			toast.success("Transfer submitted", {
				description: `Tx ${result.transactionHash.slice(0, 18)}… — refresh balance after confirmation.`,
			});
			setAmount("");
			onOpenChange(false);
			await onTransferred();
		} catch (err) {
			const message =
				err instanceof Error ? err.message : "Transfer could not be completed";
			toast.error(message);
		}
	};

	const balanceLabel =
		selectedSnapshot?.balanceWei != null
			? `${formatOkbBalanceWei(selectedSnapshot.balanceWei)} ${selectedSnapshot.nativeSymbol}`
			: "—";

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Transfer operator funds</DialogTitle>
					<DialogDescription>
						Send OKB from your publishing wallet to another address. Network fees
						are paid from the same balance.
					</DialogDescription>
				</DialogHeader>

				<div className="flex flex-col gap-4 text-sm">
					<div className="rounded-lg border bg-muted/30 p-3 space-y-1">
						<p className="text-muted-foreground">From</p>
						<ExplorerAddress
							address={operatorAddress}
							chainId={selectedSnapshot?.chainId ?? 1952}
						/>
						<p className="text-xs text-muted-foreground pt-1">
							Available: <span className="font-medium tabular-nums">{balanceLabel}</span>
						</p>
					</div>

					{selectableNetworks.length > 1 ? (
						<div className="grid gap-2">
							<Label htmlFor="operator-transfer-network">Network</Label>
							<Select
								value={networkKey}
								onValueChange={setNetworkKey}
								disabled={transfer.isPending}
							>
								<SelectTrigger id="operator-transfer-network">
									<SelectValue placeholder="Select network" />
								</SelectTrigger>
								<SelectContent>
									{selectableNetworks.map((snap) => {
										const key = snap.networkProfile ?? snap.networkName;
										return (
											<SelectItem key={key} value={key}>
												{snap.networkName} (chain {snap.chainId})
											</SelectItem>
										);
									})}
								</SelectContent>
							</Select>
						</div>
					) : null}

					<div className="grid gap-2">
						<div className="flex items-center justify-between gap-2">
							<Label htmlFor="operator-transfer-recipient">Recipient</Label>
							{linkedWalletShortcut ? (
								<Button
									type="button"
									variant="link"
									className="h-auto p-0 text-xs"
									onClick={onUseLinkedWallet}
								>
									Use linked wallet
								</Button>
							) : null}
						</div>
						<Input
							id="operator-transfer-recipient"
							value={recipient}
							onChange={(e) => setRecipient(e.target.value)}
							placeholder="0x…"
							disabled={transfer.isPending}
							autoComplete="off"
						/>
					</div>

					<div className="grid gap-2">
						<Label htmlFor="operator-transfer-amount">Amount (OKB)</Label>
						<Input
							id="operator-transfer-amount"
							type="text"
							inputMode="decimal"
							value={amount}
							onChange={(e) => setAmount(e.target.value)}
							disabled={transfer.isPending}
						/>
					</div>

					<p className="text-xs text-muted-foreground">
						Transfers are irreversible. Leave enough OKB for future publishes, or
						top up again before deploying.
					</p>
				</div>

				<DialogFooter className="gap-2 sm:gap-0">
					<Button
						type="button"
						variant="outline"
						onClick={() => onOpenChange(false)}
						disabled={transfer.isPending}
					>
						Cancel
					</Button>
					<Button
						type="button"
						onClick={() => void onSubmit()}
						disabled={transfer.isPending}
					>
						{transfer.isPending ? (
							<Loader2 className="mr-2 size-4 animate-spin" />
						) : (
							<ArrowUpRight className="mr-2 size-4" />
						)}
						Transfer OKB
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};