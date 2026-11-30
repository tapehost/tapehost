import { ChevronsUpDown } from "lucide-react";
import { useRouter } from "next/router";
import { resetPostHog } from "@/components/shared/analytics";
import { UserAccountAvatar } from "@/components/shared/user-account-avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	getUserDisplayName,
	getUserSecondaryLabel,
} from "@/lib/user-identity";
import { getFallbackAvatarInitials } from "@/lib/utils";
import { api } from "@/utils/api";
import { useProtectedTapehostUser } from "@/src/hooks/use-protected-tapehost-user";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";
import { useTapehostWalletExit } from "@/src/hooks/use-tapehost-wallet-exit";
import { ModeToggle } from "../ui/modeToggle";
import { SidebarMenuButton } from "../ui/sidebar";

const _AUTO_CHECK_UPDATES_INTERVAL_MINUTES = 7;

export const UserNav = () => {
	const router = useRouter();
	const exitWalletSession = useTapehostWalletExit();
	const { data } = useProtectedTapehostUser();
	const { sessionUserImage } = useTapehostSession();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: isServerless } = api.settings.isServerless.useQuery();

	const displayName = getUserDisplayName(data?.user);
	const secondaryLabel = getUserSecondaryLabel(data?.user);
	const avatarInitials = getFallbackAvatarInitials(displayName);

	// const { mutateAsync } = api.auth.logout.useMutation();

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<SidebarMenuButton
					size="lg"
					className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
				>
					<UserAccountAvatar
						image={data?.user?.image ?? sessionUserImage}
						initials={avatarInitials}
						alt={displayName}
						className="h-8 w-8"
					/>
					<div className="grid flex-1 text-left text-sm leading-tight">
						<span className="truncate font-semibold">{displayName}</span>
						{secondaryLabel ? (
							<span className="truncate text-xs font-mono">{secondaryLabel}</span>
						) : null}
					</div>
					<ChevronsUpDown className="ml-auto size-4" />
				</SidebarMenuButton>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
				side="bottom"
				align="end"
				sideOffset={4}
			>
				<div className="flex items-center justify-between px-2 py-1.5">
					<DropdownMenuLabel className="flex flex-col">
						My Account
						{secondaryLabel ? (
							<span className="text-xs font-normal text-muted-foreground font-mono">
								{secondaryLabel}
							</span>
						) : null}
					</DropdownMenuLabel>
					<ModeToggle />
				</div>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem
						className="cursor-pointer"
						onClick={() => {
							router.push("/profile");
						}}
					>
						Profile
					</DropdownMenuItem>
					{isServerless ? null : !isCloud ? (
						<>
							{permissions?.monitoring.read && permissions?.docker.read && (
								<DropdownMenuItem
									className="cursor-pointer"
									onClick={() => {
										router.push("/monitoring");
									}}
								>
									Monitoring
								</DropdownMenuItem>
							)}
							{permissions?.traefikFiles.read && (
								<DropdownMenuItem
									className="cursor-pointer"
									onClick={() => {
										router.push("/traefik");
									}}
								>
									Traefik
								</DropdownMenuItem>
							)}
							{permissions?.docker.read && (
								<DropdownMenuItem
									className="cursor-pointer"
									onClick={() => {
										router.push("/docker", undefined, {
											shallow: true,
										});
									}}
								>
									Docker
								</DropdownMenuItem>
							)}
						</>
					) : (
						permissions?.organization.update && (
							<DropdownMenuItem
								className="cursor-pointer"
								onClick={() => {
									router.push("/servers");
								}}
							>
								Servers
							</DropdownMenuItem>
						)
					)}
				</DropdownMenuGroup>
				{!isServerless && isCloud && data?.role === "owner" && (
					<DropdownMenuItem
						className="cursor-pointer"
						onClick={() => {
							router.push("/billing");
						}}
					>
						Billing
					</DropdownMenuItem>
				)}
				<DropdownMenuSeparator />
				<DropdownMenuItem
					className="cursor-pointer"
					onClick={() => void exitWalletSession()}
				>
					Log out
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
};
