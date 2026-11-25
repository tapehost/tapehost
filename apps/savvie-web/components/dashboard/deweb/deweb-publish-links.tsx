import { ExternalLink, Globe } from "lucide-react";
import Link from "next/link";
import {
	type DewebPublishSnapshot,
	tapeViewerUrl,
	xlayerTxUrl,
} from "@/lib/tapekit";
import { Button } from "@/components/ui/button";

type Props = {
	snapshot: DewebPublishSnapshot;
	compact?: boolean;
	/** When true with `compact`, only show the Tape site action (home hero). */
	minimal?: boolean;
};

export const DewebPublishLinks = ({ snapshot, compact, minimal }: Props) => {
	const viewer = tapeViewerUrl(snapshot.container);

	return (
		<div
			className={
				compact
					? minimal
						? "w-full sm:w-auto"
						: "flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
					: "flex flex-col gap-3 rounded-lg border bg-muted/30 p-4"
			}
		>
			{!compact ? (
				<p className="text-sm font-medium">DeWEB on X Layer testnet (chain 1952)</p>
			) : null}
			<Button
				asChild
				size="sm"
				variant={compact && !minimal ? "secondary" : "default"}
				className={minimal ? "w-full sm:w-auto" : undefined}
			>
				<Link href={viewer} target="_blank" rel="noopener noreferrer">
					<Globe className="size-4" />
					Open Tape site
					<ExternalLink className="size-3 opacity-70" />
				</Link>
			</Button>
			{!minimal &&
			snapshot.transactionHashes &&
			snapshot.transactionHashes.length > 0 ? (
				<details className="min-w-0 text-xs sm:ml-auto">
					<summary className="cursor-pointer list-none text-muted-foreground transition-colors hover:text-foreground">
						{snapshot.transactionHashes.length} on-chain transaction
						{snapshot.transactionHashes.length === 1 ? "" : "s"}
					</summary>
					<ul className="mt-2 flex flex-col gap-1 max-h-32 overflow-y-auto">
						{snapshot.transactionHashes.map((tx) => (
							<li key={tx}>
								<a
									href={xlayerTxUrl(tx)}
									target="_blank"
									rel="noopener noreferrer"
									className="font-mono text-[11px] text-primary hover:underline break-all"
								>
									{tx}
								</a>
							</li>
						))}
					</ul>
				</details>
			) : null}
		</div>
	);
};