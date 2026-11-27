import copy from "copy-to-clipboard";
import {
	AlertCircle,
	CheckCircle2,
	Copy,
	ExternalLink,
	Globe,
	Loader2,
	RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	buildDewebTapeAccess,
	type DewebTapeAccess,
} from "@/lib/deweb-tape-access";
import { type DewebPublishSnapshot, xlayerTxUrl } from "@/lib/tapekit";
import { DateTooltip } from "@/components/shared/date-tooltip";
import { cn } from "@/lib/utils";

type Props = {
	snapshot: DewebPublishSnapshot;
	deploymentId?: string;
	compact?: boolean;
	/** When true with `compact`, only show the primary site action (home hero). */
	minimal?: boolean;
	onRetryBinding?: () => void | Promise<void>;
	retryBindingLoading?: boolean;
};

const copyTapeUrl = (url: string) => {
	copy(url);
	toast.success("Tape URL copied");
};

function compactStatusLine(access: DewebTapeAccess): string | null {
	switch (access.accessState) {
		case "binding_failed":
			return (
				access.bindingError?.trim() ||
				"Tape URL binding failed — retry without re-uploading."
			);
		case "published_only":
			return "On-chain — confirming Tape URL…";
		case "expired":
			return "Tape URL expired — renew binding to restore the link.";
		case "legacy":
			return "Open via container address (legacy publish).";
		default:
			return null;
	}
}

function fullStatusMessage(access: DewebTapeAccess): string | null {
	switch (access.accessState) {
		case "binding_failed":
			return (
				access.bindingError?.trim() ||
				"Your site is on-chain, but the Tape URL is not active yet. Retry binding without redeploying."
			);
		case "published_only":
			return "Site published. The Tape URL appears once binding confirms.";
		case "expired":
			return "This Tape URL is no longer live. Renew binding to restore it.";
		case "legacy":
			return "This deployment predates Tape URL binding. Use the container viewer below.";
		default:
			return null;
	}
}

export const DewebPublishLinks = ({
	snapshot,
	compact,
	minimal,
	onRetryBinding,
	retryBindingLoading,
}: Props) => {
	const access = buildDewebTapeAccess(snapshot);
	const openHref = access.tapeUrlReady ? access.tapeUrl : null;
	const showContainerFallback =
		access.websitePublished && !access.tapeUrlReady && access.containerViewerUrl;
	const statusLine = compact ? compactStatusLine(access) : fullStatusMessage(access);

	const openButton = openHref ? (
		<Button asChild size="sm" className="h-8 gap-1.5">
			<Link href={openHref} target="_blank" rel="noopener noreferrer">
				<Globe className="size-3.5" />
				Open site
				<ExternalLink className="size-3 opacity-60" />
			</Link>
		</Button>
	) : showContainerFallback ? (
		<Button asChild size="sm" variant="secondary" className="h-8 gap-1.5">
			<Link
				href={access.containerViewerUrl}
				target="_blank"
				rel="noopener noreferrer"
			>
				<Globe className="size-3.5" />
				Open site
				<ExternalLink className="size-3 opacity-60" />
			</Link>
		</Button>
	) : null;

	const retryButton =
		access.bindingRetryAvailable && onRetryBinding ? (
			<Button
				type="button"
				size="sm"
				variant="outline"
				className="h-8 gap-1.5"
				disabled={retryBindingLoading}
				onClick={() => void onRetryBinding()}
			>
				{retryBindingLoading ? (
					<Loader2 className="size-3.5 animate-spin" />
				) : (
					<RefreshCw className="size-3.5" />
				)}
				Retry binding
			</Button>
		) : null;

	if (minimal) {
		return openButton;
	}

	if (compact) {
		const label = access.tapeName?.trim() || (openHref ? openHref : null);
		return (
			<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
				<div className="flex min-w-0 items-start gap-2">
					<span
						className={cn(
							"mt-1.5 size-2 shrink-0 rounded-full",
							access.accessState === "live"
								? "bg-emerald-500"
								: access.accessState === "binding_failed"
									? "bg-red-500"
									: access.accessState === "published_only"
										? "bg-amber-500"
										: "bg-muted-foreground/50",
						)}
						aria-hidden
					/>
					<div className="min-w-0 space-y-0.5">
						{label && openHref ? (
							<Link
								href={openHref}
								target="_blank"
								rel="noopener noreferrer"
								className="block truncate text-sm font-medium tracking-tight hover:underline"
							>
								{label}
							</Link>
						) : statusLine ? (
							<p className="text-sm text-muted-foreground">{statusLine}</p>
						) : (
							<p className="text-sm text-muted-foreground">DeWEB publish</p>
						)}
					</div>
				</div>
				<div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
					{openHref ? (
						<Button
							type="button"
							size="sm"
							variant="ghost"
							className="h-8 px-2"
							onClick={() => copyTapeUrl(openHref)}
							aria-label="Copy Tape URL"
						>
							<Copy className="size-3.5" />
						</Button>
					) : (
						openButton
					)}
					{openHref ? (
						<Button asChild size="sm" variant="outline" className="h-8 px-2">
							<Link
								href={openHref}
								target="_blank"
								rel="noopener noreferrer"
								aria-label="Open Tape site"
							>
								<ExternalLink className="size-3.5" />
							</Link>
						</Button>
					) : null}
					{retryButton}
				</div>
			</div>
		);
	}

	const active = access.accessState === "live";

	return (
		<div className="flex flex-col gap-3 rounded-xl border bg-muted/20 p-4">
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="min-w-0 space-y-1">
					<p className="text-xs text-muted-foreground">{access.networkLabel}</p>
					<div className="flex flex-wrap items-center gap-2">
						{active && openHref ? (
							<Link
								href={openHref}
								target="_blank"
								rel="noopener noreferrer"
								className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600 hover:underline dark:text-emerald-400"
							>
								<CheckCircle2 className="size-4" />
								{access.tapeName ?? "Open Tape site"}
							</Link>
						) : access.accessState === "binding_failed" ? (
							<span className="inline-flex items-center gap-1.5 text-sm font-medium text-destructive">
								<AlertCircle className="size-4" />
								Binding failed
							</span>
						) : (
							<span className="text-sm font-medium text-foreground">
								{access.tapeName ?? "DeWEB site"}
							</span>
						)}
					</div>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{openHref ? (
						<Button
							type="button"
							size="sm"
							variant="outline"
							onClick={() => copyTapeUrl(openHref)}
						>
							<Copy className="size-4" />
							Copy URL
						</Button>
					) : null}
					{openButton}
					{retryButton}
				</div>
			</div>

			{statusLine && !active ? (
				<p className="text-sm text-muted-foreground">{statusLine}</p>
			) : null}

			{!active && access.container ? (
				<details className="text-xs text-muted-foreground">
					<summary className="cursor-pointer list-none hover:text-foreground">
						On-chain details
					</summary>
					<dl className="mt-2 space-y-2">
						<div>
							<dt className="sr-only">Container</dt>
							<dd className="font-mono text-[11px] break-all">{access.container}</dd>
						</div>
						{access.paidUntil ? (
							<div className="flex gap-2">
								<dt>Paid until</dt>
								<dd>
									<DateTooltip date={access.paidUntil} />
								</dd>
							</div>
						) : null}
						{access.bindingTransactionHash ? (
							<div>
								<dt className="mb-0.5">Binding tx</dt>
								<dd>
									<a
										href={xlayerTxUrl(access.bindingTransactionHash)}
										target="_blank"
										rel="noopener noreferrer"
										className="font-mono text-[11px] text-primary hover:underline break-all"
									>
										{access.bindingTransactionHash.slice(0, 10)}…
										{access.bindingTransactionHash.slice(-8)}
									</a>
								</dd>
							</div>
						) : null}
					</dl>
				</details>
			) : null}
		</div>
	);
};