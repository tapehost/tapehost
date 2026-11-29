import { GitBranch, GitCommit } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
	shortSha?: string | null;
	message?: string | null;
	branch?: string | null;
	commitHref?: string | null;
	className?: string;
};

export function DeploymentCommitLine({
	shortSha,
	message,
	branch,
	commitHref,
	className,
}: Props) {
	if (!shortSha && !message && !branch) {
		return null;
	}

	return (
		<div className={cn("flex min-w-0 flex-col gap-1", className)}>
			{branch ? (
				<div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
					<GitBranch className="size-3.5 shrink-0 opacity-80" aria-hidden />
					<span className="truncate font-medium text-foreground">{branch}</span>
				</div>
			) : null}
			{shortSha || message ? (
				<div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
					<GitCommit className="size-3.5 shrink-0 opacity-80" aria-hidden />
					{shortSha ? (
						commitHref ? (
							<a
								href={commitHref}
								target="_blank"
								rel="noreferrer"
								className="shrink-0 font-mono font-medium text-foreground hover:underline"
							>
								{shortSha}
							</a>
						) : (
							<span className="shrink-0 font-mono font-medium text-foreground">
								{shortSha}
							</span>
						)
					) : null}
					{message ? (
						commitHref ? (
							<a
								href={commitHref}
								target="_blank"
								rel="noreferrer"
								className="min-w-0 truncate text-foreground hover:underline"
							>
								{message}
							</a>
						) : (
							<span className="min-w-0 truncate text-foreground">{message}</span>
						)
					) : null}
				</div>
			) : null}
		</div>
	);
}