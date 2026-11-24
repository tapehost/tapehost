import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { tapeViewerUrl } from "@/lib/tapekit";
import { useMemo, useState } from "react";

export const TapeBrowser = ({ initialContainer }: { initialContainer?: string }) => {
	const [container, setContainer] = useState(initialContainer?.trim() ?? "");
	const iframeSrc = useMemo(() => {
		const c = container.trim();
		if (!/^0x[a-fA-F0-9]{40}$/.test(c)) return null;
		return tapeViewerUrl(c);
	}, [container]);

	return (
		<div className="flex flex-col gap-4 h-full min-h-[70vh]">
			<form
				className="flex flex-wrap gap-2"
				onSubmit={(e) => {
					e.preventDefault();
				}}
			>
				<Input
					className="font-mono text-sm max-w-xl"
					placeholder="0x… container address"
					value={container}
					onChange={(e) => setContainer(e.target.value)}
				/>
				<Button
					type="button"
					variant="secondary"
					disabled={!iframeSrc}
					onClick={() => {
						if (iframeSrc) window.open(iframeSrc, "_blank", "noopener,noreferrer");
					}}
				>
					Open in new tab
				</Button>
			</form>
			{iframeSrc ? (
				<iframe
					title="TapeKit testnet viewer"
					src={iframeSrc}
					className="flex-1 w-full min-h-[60vh] rounded-lg border bg-background"
				/>
			) : (
				<p className="text-sm text-muted-foreground">
					Enter a valid container address from a successful static deploy.
				</p>
			)}
		</div>
	);
};