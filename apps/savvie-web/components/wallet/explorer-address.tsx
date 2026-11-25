import { ExternalLink } from "lucide-react";
import { type CSSProperties, useMemo } from "react";
import { cn } from "@/lib/utils";
import { getBlockExplorerAddressUrl } from "@/lib/wallet-auth/block-explorer";
import { shortenWalletAddress } from "@/lib/wallet-auth/wallet-login-state";

type Props = {
	address: string;
	chainId?: number | null;
	className?: string;
	/** Show a small deterministic gradient tile (Scaffold-ETH blockie fallback). */
	showAvatar?: boolean;
	disableLink?: boolean;
};

const addressTileStyle = (address: string): CSSProperties => {
	let hash = 0;
	for (let i = 0; i < address.length; i++) {
		hash = (hash << 5) - hash + address.charCodeAt(i);
		hash |= 0;
	}
	const hue = Math.abs(hash) % 360;
	return {
		background: `linear-gradient(135deg, hsl(${hue} 65% 48%), hsl(${(hue + 48) % 360} 65% 38%))`,
	};
};

export const AddressBlob = ({
	address,
	className,
}: {
	address: string;
	className?: string;
}) => {
	const tileStyle = useMemo(
		() => addressTileStyle(address.toLowerCase()),
		[address],
	);

	return (
		<span
			className={cn("size-5 shrink-0 rounded-full ring-1 ring-border", className)}
			style={tileStyle}
			aria-hidden
		/>
	);
};

export const ExplorerAddress = ({
	address,
	chainId,
	className,
	showAvatar = true,
	disableLink = false,
}: Props) => {
	const short = shortenWalletAddress(address);
	const href = useMemo(
		() => getBlockExplorerAddressUrl(address, chainId),
		[address, chainId],
	);
	const label = (
		<span className="font-mono text-sm tracking-tight">{short}</span>
	);

	const content = (
		<>
			{showAvatar ? <AddressBlob address={address} /> : null}
			{label}
			{href && !disableLink ? (
				<ExternalLink className="size-3.5 shrink-0 opacity-60" aria-hidden />
			) : null}
		</>
	);

	if (!href || disableLink) {
		return (
			<span
				className={cn(
					"inline-flex items-center gap-2 text-foreground",
					className,
				)}
			>
				{content}
			</span>
		);
	}

	return (
		<a
			href={href}
			target="_blank"
			rel="noopener noreferrer"
			className={cn(
				"inline-flex items-center gap-2 rounded-md text-foreground transition-colors hover:text-primary",
				className,
			)}
		>
			{content}
		</a>
	);
};