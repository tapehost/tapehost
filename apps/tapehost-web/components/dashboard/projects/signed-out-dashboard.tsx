import { FolderIcon, Wallet } from "lucide-react";

export const SignedOutDashboard = () => (
	<div className="flex min-h-[50vh] w-full flex-col items-center justify-center gap-4 px-6 text-center">
		<div className="flex size-14 items-center justify-center rounded-2xl border bg-muted/30">
			<FolderIcon className="size-7 text-muted-foreground" />
		</div>
		<div className="max-w-md space-y-2">
			<h2 className="text-xl font-semibold tracking-tight">Sign in to view projects</h2>
			<p className="text-sm text-muted-foreground">
				Connect your wallet with the button in the top right, then complete sign-in
				when you see the{" "}
				<span className="inline-flex items-center rounded-full border border-amber-400/80 bg-amber-400/90 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-amber-950">
					Sign in required
				</span>{" "}
				pill.
			</p>
		</div>
		<p className="flex items-center gap-2 text-xs text-muted-foreground">
			<Wallet className="size-3.5" />
			Your dashboard stays visible — data loads after you sign in.
		</p>
	</div>
);