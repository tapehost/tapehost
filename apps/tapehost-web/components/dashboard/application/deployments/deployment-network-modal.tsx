import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { RouterOutputs } from "@/utils/api";

export type DeployableNetworkProfile =
	| "operator-testnet-1952"
	| "operator-mainnet-fork";

type NetworkOption = RouterOutputs["deployment"]["listDeploymentNetworks"][number];

type Props = {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	options: NetworkOption[];
	selected: DeployableNetworkProfile;
	onSelect: (profile: DeployableNetworkProfile) => void;
	onConfirm: () => void;
	loading?: boolean;
};

export const DeploymentNetworkModal = ({
	open,
	onOpenChange,
	options,
	selected,
	onSelect,
	onConfirm,
	loading,
}: Props) => {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Deploy your project</DialogTitle>
					<DialogDescription>
						Choose a deployment network. Testnet and mainnet fork deployments
						coexist independently.
					</DialogDescription>
				</DialogHeader>
				<ul className="flex flex-col gap-2">
					{options.map((opt) => {
						const isSelected = selected === opt.networkProfile;
						const isFork = opt.networkProfile === "operator-mainnet-fork";
						return (
							<li key={opt.networkProfile}>
								<button
									type="button"
									disabled={loading}
									onClick={() =>
										onSelect(opt.networkProfile as DeployableNetworkProfile)
									}
									className={cn(
										"w-full rounded-lg border p-4 text-left transition-colors",
										isSelected
											? "border-primary bg-primary/5"
											: "hover:bg-muted/50",
									)}
								>
									<div className="flex items-center justify-between gap-2">
										<span className="font-medium">{opt.label}</span>
										{opt.default ? (
											<span className="text-xs text-muted-foreground">
												Default
											</span>
										) : null}
									</div>
									<p className="mt-1 text-sm text-muted-foreground">
										{opt.description}
									</p>
									{isFork ? (
										<p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
											Local mainnet fork only — same contracts as live mainnet;
											requires Anvil. No real OKB.
										</p>
									) : null}
								</button>
							</li>
						);
					})}
				</ul>
				<DialogFooter className="gap-2 sm:gap-0">
					<Button
						type="button"
						variant="outline"
						onClick={() => onOpenChange(false)}
					>
						Cancel
					</Button>
					<Button type="button" disabled={loading} onClick={onConfirm}>
						Continue
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
};