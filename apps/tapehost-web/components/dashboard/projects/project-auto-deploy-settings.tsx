import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export type AutoDeployNetworks = {
	autoDeployTestnet: boolean;
	autoDeployMainnet: boolean;
};

const NETWORK_ROWS = [
	{
		key: "autoDeployTestnet" as const,
		title: "Testnet",
		subtitle: "X Layer testnet · chain 1952",
		detail: "Default. Same publish steps as mainnet on faucet OKB.",
	},
	{
		key: "autoDeployMainnet" as const,
		title: "Mainnet",
		subtitle: "X Layer mainnet · chain 196",
		detail: "Live OKB on your operator wallet.",
	},
];

type Props = {
	autoDeploy: boolean;
	networks: AutoDeployNetworks;
	onAutoDeployChange: (enabled: boolean) => void;
	onNetworkChange: (
		key: keyof AutoDeployNetworks,
		enabled: boolean,
	) => void;
};

export const ProjectAutoDeploySettings = ({
	autoDeploy,
	networks,
	onAutoDeployChange,
	onNetworkChange,
}: Props) => {
	return (
		<Card className="w-full min-w-0 border bg-background">
			<CardHeader>
				<CardTitle className="text-lg">Deployment</CardTitle>
				<CardDescription>
					Automatically build and publish when you push to the production branch
					(or when a tag is created, if configured).
				</CardDescription>
			</CardHeader>
			<CardContent className="flex flex-col gap-6">
				<div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/20 px-4 py-3">
					<div className="space-y-0.5">
						<Label
							htmlFor="project-auto-deploy-enabled"
							className="text-sm font-medium"
						>
							Auto deploy
						</Label>
						<p className="text-xs text-muted-foreground">
							{autoDeploy
								? "Git pushes on the production branch trigger a deployment."
								: "Deployments run only when you deploy manually."}
						</p>
					</div>
					<Switch
						id="project-auto-deploy-enabled"
						aria-label="Enable auto deploy on push"
						checked={autoDeploy}
						onCheckedChange={onAutoDeployChange}
					/>
				</div>

				<div
					className={cn(
						"flex flex-col gap-3 transition-opacity",
						!autoDeploy && "pointer-events-none opacity-45",
					)}
					aria-hidden={!autoDeploy}
				>
					
					<div className="flex flex-col gap-2 md:flex-row md:items-stretch">
						{NETWORK_ROWS.map((row) => {
							const enabled = networks[row.key];
							const switchId = `project-auto-deploy-${row.key}`;
							return (
								<div
									key={row.key}
									className={cn(
										"flex min-h-28 flex-col justify-between gap-3 rounded-lg border p-4 md:min-h-0 md:flex-1",
										enabled
											? "border-primary/40 bg-primary/5"
											: "border-border bg-muted/10",
									)}
								>
									<div className="space-y-1 pr-2">
										<p className="text-sm font-medium">{row.title}</p>
										<p className="text-xs text-muted-foreground">
											{row.subtitle}
										</p>
										
									</div>
									<div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
										<Label
											htmlFor={switchId}
											className="text-xs font-normal text-muted-foreground"
										>
											{enabled ? "On" : "Off"}
										</Label>
										<Switch
											id={switchId}
											aria-label={`Auto deploy to ${row.title}`}
											checked={enabled}
											disabled={!autoDeploy}
											onCheckedChange={(next) =>
												onNetworkChange(row.key, next)
											}
										/>
									</div>
								</div>
							);
						})}
					</div>
				</div>
			</CardContent>
		</Card>
	);
};