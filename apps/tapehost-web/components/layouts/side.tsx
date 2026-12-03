"use client";
import type { inferRouterOutputs } from "@trpc/server";
import {
	Activity,
	BarChartHorizontalBigIcon,
	Bell,
	BlocksIcon,
	BookIcon,
	BotIcon,
	Box,
	Boxes,
	ChevronRight,
	ChevronsUpDown,
	CircleHelp,
	ExternalLink,
	ClipboardList,
	Clock,
	CreditCard,
	Folder,
	Forward,
	GalleryVerticalEnd,
	GitBranch,
	Globe,
	HardDrive,
	House,
	Key,
	KeyRound,
	LayoutGrid,
	Loader2,
	LogIn,
	type LucideIcon,
	Package,
	Palette,
	PenBoxIcon,
	Plus,
	ScrollText,
	Server,
	Shield,
	ShieldCheck,
	Smartphone,
	Star,
	Tags,
	Trash2,
	User,
	Users,
	Vault,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRouter } from "next/router";
import { formatDistanceToNow } from "date-fns";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { TrialBanner } from "@/components/dashboard/billing/trial-banner";
import { OperatorFundingBannerBar } from "@/components/dashboard/operator/operator-funding-ux";
import { AddOrganization } from "@/components/dashboard/organization/handle-organization";
import { ProjectBreadcrumbNav } from "@/components/shared/advance-breadcrumb";
import { DialogAction } from "@/components/shared/dialog-action";
import { OrganizationLogo } from "@/components/shared/organization-logo";
import { TruncateTooltip } from "@/components/shared/truncate-tooltip";
import { Badge } from "@/components/ui/badge";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/components/ui/command";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import {
	SIDEBAR_COOKIE_NAME,
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarInset,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarMenuSub,
	SidebarMenuSubButton,
	SidebarMenuSubItem,
	SidebarProvider,
	SidebarRail,
	SidebarTrigger,
	useSidebar,
} from "@/components/ui/sidebar";
import { StudioNavTree } from "@/components/studio/studio-nav-tree";
import { UserAccountAvatar } from "@/components/shared/user-account-avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { TimeBadge } from "@/components/ui/time-badge";
import { acceptOrganizationInvitation } from "@/lib/invitation/accept-organization-invitation";
import { rejectOrganizationInvitation } from "@/lib/invitation/reject-organization-invitation";
import { authClient } from "@/lib/auth-client";
import {
	getNotificationsReadAt,
	markNotificationsRead,
} from "@/lib/notifications-read-cursor";
import { openTapeViewerShell } from "@/lib/tape-viewer-shell";
import {
	getUserDisplayName,
} from "@/lib/user-identity";
import { readSidebarOpenFromCookie } from "@/lib/sidebar-cookie";
import { cn, getFallbackAvatarInitials } from "@/lib/utils";
import type { AppRouter } from "@/server/api/root";
import { useProtectedTapehostUser } from "@/src/hooks/use-protected-tapehost-user";
import { useTapehostSession } from "@/src/hooks/use-tapehost-session";
import { useWalletTapehostSync } from "@/src/providers/wallet-tapehost-sync-provider";
import { api } from "@/utils/api";
import { UpdateServerButton } from "./update-server";
import { UserNav } from "./user-nav";

// The types of the queries we are going to use
type AuthQueryOutput = inferRouterOutputs<AppRouter>["user"]["get"];
type PermissionsOutput =
	inferRouterOutputs<AppRouter>["user"]["getPermissions"];

type EnabledOpts = {
	auth?: AuthQueryOutput;
	permissions?: PermissionsOutput;
	isCloud: boolean;
	isServerless: boolean;
	walletAuthEnabled?: boolean;
};

type SingleNavItem = {
	isSingle?: true;
	title: string;
	url: string;
	icon?: LucideIcon;
	isEnabled?: (opts: EnabledOpts) => boolean;
	/** Opens the Tape viewer shell in a new tab instead of in-app navigation. */
	openTapeViewer?: boolean;
};

// NavItem type
// Consists of a single item or a group of items
// If `isSingle` is true or undefined, the item is a single item
// If `isSingle` is false, the item is a group of items
type NavItem =
	| SingleNavItem
	| {
			isSingle: false;
			title: string;
			icon: LucideIcon;
			items: SingleNavItem[];
			isEnabled?: (opts: EnabledOpts) => boolean;
	  };

// ExternalLink type
// Represents an external link item (used for the help section)
type ExternalLink = {
	name: string;
	url: string;
	icon: React.ComponentType<{ className?: string }>;
	isEnabled?: (opts: EnabledOpts) => boolean;
};

// Menu type
// Consists of home, settings, and help items
type Menu = {
	home: NavItem[];
	settings: NavItem[];
	help: ExternalLink[];
};

const OPERATOR_NAV_ITEM: SingleNavItem = {
	isSingle: true,
	title: "Operator",
	url: "/operator",
	icon: Shield,
	isEnabled: ({ walletAuthEnabled }) => walletAuthEnabled === true,
};

const TAPE_VIEWER_NAV_ITEM: SingleNavItem = {
	isSingle: true,
	title: "Tape browser",
	url: "",
	icon: Globe,
	openTapeViewer: true,
};

const STUDIO_NAV_ITEM: SingleNavItem = {
	isSingle: true,
	title: "Studio",
	url: "/studio",
	icon: BotIcon,
	isEnabled: ({ permissions }) => !!permissions?.project.create,
};

// Menu items
// Consists of unfiltered home, settings, and help items
// The items are filtered based on the user's role and permissions
// The `isEnabled` function is called to determine if the item should be displayed
const MENU: Menu = {
	home: [
		{
			isSingle: true,
			title: "Home",
			url: "/home",
			icon: House,
		},
		{
			isSingle: true,
			title: "Projects",
			url: "/projects",
			icon: Folder,
		},
		STUDIO_NAV_ITEM,
		TAPE_VIEWER_NAV_ITEM,
		OPERATOR_NAV_ITEM,
		{
			isSingle: true,
			title: "Overview",
			url: "/overview",
			icon: LayoutGrid,
			// Only enabled for users with access to services
			isEnabled: ({ permissions }) => !!permissions?.service.read,
		},
		{
			isSingle: true,
			title: "Monitoring",
			url: "/monitoring",
			icon: BarChartHorizontalBigIcon,
			// Only enabled in non-cloud environments (product decision) and if user has monitoring.read and docker.read
			isEnabled: ({ isCloud, permissions }) =>
				!isCloud &&
				!!permissions?.monitoring.read &&
				!!permissions?.docker.read,
		},
		{
			isSingle: true,
			title: "Schedules",
			url: "/schedules",
			icon: Clock,
			isEnabled: ({ permissions }) => !!permissions?.organization.update,
		},
		{
			isSingle: true,
			title: "Sandboxes",
			url: "/sandboxes",
			icon: Box,
			isEnabled: ({ permissions }) => !!permissions?.sandbox.read,
		},
		{
			isSingle: true,
			title: "Traefik File System",
			url: "/traefik",
			icon: GalleryVerticalEnd,
			// Only enabled for users with access to Traefik files
			isEnabled: ({ permissions }) => !!permissions?.traefikFiles.read,
		},
		{
			isSingle: true,
			title: "Docker",
			url: "/docker",
			icon: BlocksIcon,
			// Only enabled for users with access to Docker
			isEnabled: ({ permissions }) => !!permissions?.docker.read,
		},
		{
			isSingle: true,
			title: "Requests",
			url: "/requests",
			icon: Forward,
			// Only enabled for users with access to Docker in non-cloud environments
			isEnabled: ({ permissions, isCloud }) =>
				!!(permissions?.docker.read && !isCloud),
		},

		// Legacy unused menu, adjusted to the new structure
		// {
		// 	isSingle: true,
		// 	title: "Projects",
		// 	url: "/projects",
		// 	icon: Folder,
		// },
		// {
		// 	isSingle: true,
		// 	title: "Monitoring",
		// 	icon: BarChartHorizontalBigIcon,
		// 	url: "/monitoring",
		// },
		// {
		//   isSingle: false,
		//   title: "Settings",
		//   icon: Settings2,
		//   items: [
		//     {
		//       title: "Profile",
		//       url: "/profile",
		//     },
		//     {
		//       title: "Users",
		//       url: "/users",
		//     },
		//     {
		//       title: "SSH Key",
		//       url: "/ssh-keys",
		//     },
		//     {
		//       title: "Git",
		//       url: "/git-providers",
		//     },
		//   ],
		// },
		// {
		//   isSingle: false,
		//   title: "Integrations",
		//   icon: BlocksIcon,
		//   items: [
		//     {
		//       title: "S3 Destinations",
		//       url: "/destinations",
		//     },
		//     {
		//       title: "Registry",
		//       url: "/registry",
		//     },
		//     {
		//       title: "Notifications",
		//       url: "/notifications",
		//     },
		//   ],
		// },
	],

	settings: [
		{
			isSingle: true,
			title: "Web Server",
			url: "/server",
			icon: Activity,
			// Only enabled for admins in non-cloud environments
			isEnabled: ({ permissions, isCloud }) =>
				!!(permissions?.organization.update && !isCloud),
		},
		{
			isSingle: true,
			title: "Profile",
			url: "/profile",
			icon: User,
		},
		{
			isSingle: true,
			title: "Sessions",
			icon: Smartphone,
			url: "/sessions",
		},
		{
			isSingle: true,
			title: "Remote Servers",
			url: "/servers",
			icon: Server,
			isEnabled: ({ permissions }) => !!permissions?.server.read,
		},
		{
			isSingle: true,
			title: "Deployments",
			url: "/remote-deployments",
			icon: Boxes,
			isEnabled: ({ permissions, isCloud }) =>
				!!(permissions?.server.read && !isCloud),
		},
		{
			isSingle: true,
			title: "Users",
			icon: Users,
			url: "/users",
			// Only enabled for users with member.read permission
			isEnabled: ({ permissions }) => !!permissions?.member.read,
		},
		{
			isSingle: true,
			title: "Audit Logs",
			icon: ClipboardList,
			url: "/audit-logs",
			isEnabled: ({ permissions }) => !!permissions?.auditLog.read,
		},
		{
			isSingle: true,
			title: "SSH Keys",
			icon: KeyRound,
			url: "/ssh-keys",
			// Only enabled for users with access to SSH keys
			isEnabled: ({ permissions }) => !!permissions?.sshKeys.read,
		},
		{
			title: "AI",
			icon: BotIcon,
			url: "/ai",
			isSingle: true,
			isEnabled: ({ permissions }) =>
				!!(
					permissions?.ai.read ||
					permissions?.ai.create ||
					permissions?.ai.update ||
					permissions?.ai.delete
				),
		},
		{
			isSingle: true,
			title: "Tags",
			url: "/tags",
			icon: Tags,
			// MVP: project tags are soft-hidden (API and /tags route remain).
			isEnabled: () => false,
		},
		{
			isSingle: true,
			title: "Git",
			url: "/git-providers",
			icon: GitBranch,
			// Only enabled for users with access to Git providers
			isEnabled: ({ permissions }) => !!permissions?.gitProviders.read,
		},
		{
			isSingle: true,
			title: "Registry",
			url: "/registry",
			icon: Package,
			isEnabled: ({ permissions }) => !!permissions?.registry.read,
		},
		{
			isSingle: true,
			title: "Logs & Metrics",
			url: "/logs-and-metrics",
			icon: ScrollText,
			isEnabled: ({ permissions }) => !!permissions?.telemetryProvider.read,
		},
		{
			isSingle: true,
			title: "Secrets",
			url: "/secrets",
			icon: Vault,
			isEnabled: ({ permissions }) => !!permissions?.vaultProvider.create,
		},
		{
			isSingle: true,
			title: "DNS Providers",
			url: "/dns",
			icon: Globe,
			isEnabled: ({ permissions }) => !!permissions?.dnsProvider.read,
		},
		{
			isSingle: true,
			title: "S3 Destinations",
			url: "/destinations",
			icon: HardDrive,
			isEnabled: ({ permissions }) => !!permissions?.destination.read,
		},

		{
			isSingle: true,
			title: "Certificates",
			url: "/certificates",
			icon: ShieldCheck,
			isEnabled: ({ permissions }) => !!permissions?.certificate.read,
		},
		{
			isSingle: true,
			title: "Notifications",
			url: "/notifications",
			icon: Bell,
			// Only enabled for users with access to notifications
			isEnabled: ({ permissions }) => !!permissions?.notification.read,
		},
		{
			isSingle: true,
			title: "Billing",
			url: "/billing",
			icon: CreditCard,
			// Only enabled for owners in cloud environments
			isEnabled: ({ auth, isCloud }) => !!(auth?.role === "owner" && isCloud),
		},
		{
			isSingle: true,
			title: "License",
			url: "/license",
			icon: Key,
			// Only enabled for owners
			isEnabled: ({ auth }) => !!(auth?.role === "owner"),
		},
		{
			isSingle: true,
			title: "SSO",
			url: "/sso",
			icon: LogIn,
			// Enabled for admins in both cloud and self-hosted (enterprise)
			isEnabled: ({ permissions }) => !!permissions?.organization.update,
		},
		{
			isSingle: true,
			title: "Whitelabeling",
			url: "/whitelabeling",
			icon: Palette,
			// Only enabled for owners in non-cloud environments (enterprise)
			isEnabled: ({ auth, isCloud }) => !!(auth?.role === "owner" && !isCloud),
		},
	],

	help: [
		{
			name: "Documentation",
			url: "https://docs.tapehost.com/docs/core",
			icon: BookIcon,
		},
		{
			name: "Support",
			url: "https://discord.gg/2tBnJ3jDJc",
			icon: CircleHelp,
		},
	],
} as const;

const SERVERLESS_MENU: Menu = {
	home: [
		{
			isSingle: true,
			title: "Home",
			url: "/home",
			icon: House,
		},
		{
			isSingle: true,
			title: "Projects",
			url: "/projects",
			icon: Folder,
		},
		STUDIO_NAV_ITEM,
		{
			isSingle: true,
			title: "Members",
			url: "/users",
			icon: Users,
		},
		OPERATOR_NAV_ITEM,
		TAPE_VIEWER_NAV_ITEM,
	],
	settings: [
		{
			isSingle: true,
			title: "Account",
			url: "/profile",
			icon: User,
		},
	],
	help: [],
};

function createMenuForAuthUser(opts: {
	auth?: AuthQueryOutput;
	permissions?: PermissionsOutput;
	isCloud: boolean;
	isServerless: boolean;
	walletAuthEnabled?: boolean;
	whitelabeling?: {
		docsUrl?: string | null;
		supportUrl?: string | null;
	} | null;
}): Menu {
	const enabledOpts: EnabledOpts = {
		auth: opts.auth,
		permissions: opts.permissions,
		isCloud: opts.isCloud,
		isServerless: opts.isServerless,
		walletAuthEnabled: opts.walletAuthEnabled,
	};

	const filterEnabled = <
		T extends {
			isEnabled?: (o: EnabledOpts) => boolean;
		},
	>(
		items: readonly T[],
	): T[] =>
		items.filter((item) =>
			!item.isEnabled ? true : item.isEnabled(enabledOpts),
		) as T[];

	if (opts.isServerless) {
		return {
			...SERVERLESS_MENU,
			home: filterEnabled(SERVERLESS_MENU.home),
		};
	}

	// Apply whitelabeling URL overrides to help items
	const helpItems = filterEnabled(MENU.help).map((item) => {
		if (opts.whitelabeling?.docsUrl && item.name === "Documentation") {
			return { ...item, url: opts.whitelabeling.docsUrl };
		}
		if (opts.whitelabeling?.supportUrl && item.name === "Support") {
			return { ...item, url: opts.whitelabeling.supportUrl };
		}
		return item;
	});

	return {
		home: filterEnabled(MENU.home),
		settings: filterEnabled(MENU.settings),
		help: helpItems,
	};
}

/**
 * Determines if an item url is active based on the current pathname
 * @returns true if the item url is active, false otherwise
 */
function isActiveRoute(opts: {
	/** The url of the item. Usually obtained from `item.url` */
	itemUrl: string;
	/** The current pathname. Usually obtained from `usePathname()` */
	pathname: string;
}): boolean {
	if (!opts.itemUrl?.trim()) return false;

	const normalizedItemUrl = opts.itemUrl?.replace("/projects", "/project");
	const normalizedPathname = opts.pathname?.replace("/projects", "/project");

	if (!normalizedPathname) return false;

	if (normalizedPathname === normalizedItemUrl) return true;

	if (normalizedPathname.startsWith(normalizedItemUrl)) {
		const nextChar = normalizedPathname.charAt(normalizedItemUrl.length);
		return nextChar === "/";
	}

	return false;
}

/**
 * Finds the active nav item based on the current pathname
 * @returns the active nav item with `SingleNavItem` type or undefined if none is active
 */
function findActiveNavItem(
	navItems: NavItem[],
	pathname: string,
): SingleNavItem | undefined {
	const found = navItems.find((item) =>
		item.isSingle !== false
			? // The current item is single, so check if the item url is active
				isActiveRoute({ itemUrl: item.url, pathname })
			: // The current item is not single, so check if any of the sub items are active
				item.items.some((item) =>
					isActiveRoute({ itemUrl: item.url, pathname }),
				),
	);

	if (found?.isSingle !== false) {
		// The found item is single, so return it
		return found;
	}

	// The found item is not single, so find the active sub item
	return found?.items.find((item) =>
		isActiveRoute({ itemUrl: item.url, pathname }),
	);
}

interface Props {
	children: React.ReactNode;
}

function SidebarNavItems({
	items,
	pathname,
}: {
	items: NavItem[];
	pathname: string;
}) {
	const router = useRouter();
	const studioProjectId =
		typeof router.query.project === "string" ? router.query.project : null;
	const [studioOpen, setStudioOpen] = useState(false);
	useEffect(() => {
		if (pathname === "/studio" && studioProjectId) setStudioOpen(true);
	}, [pathname, studioProjectId]);

	return (
		<>
			{items.map((item) => {
				const isSingle = item.isSingle !== false;
				const isActive =
					isSingle && item.openTapeViewer
						? false
						: isSingle
							? isActiveRoute({ itemUrl: item.url, pathname })
							: item.items.some((item) =>
									isActiveRoute({ itemUrl: item.url, pathname }),
								);

				const isStudio = isSingle && item.url === "/studio";

				return (
					<Collapsible
						key={item.title}
						asChild
						open={isStudio ? studioOpen : undefined}
						onOpenChange={isStudio ? setStudioOpen : undefined}
						defaultOpen={isStudio ? false : isActive}
						className="group/collapsible"
					>
						<SidebarMenuItem>
							{isStudio ? (
								<>
									<CollapsibleTrigger asChild>
										<SidebarMenuButton
											tooltip={item.title}
											isActive={isActive}
										>
											{item.icon && <item.icon />}
											<span>{item.title}</span>
											<ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
										</SidebarMenuButton>
									</CollapsibleTrigger>
									<CollapsibleContent>
										<StudioNavTree />
									</CollapsibleContent>
								</>
							) : isSingle && item.openTapeViewer ? (
								<SidebarMenuButton
									type="button"
									tooltip={`${item.title} (opens in new tab)`}
									className="flex w-full items-center gap-2"
									onClick={() => openTapeViewerShell()}
								>
									{item.icon && <item.icon />}
									<span className="flex-1 text-left">{item.title}</span>
									<ExternalLink
										className="size-3.5 shrink-0 opacity-60"
										aria-hidden
									/>
								</SidebarMenuButton>
							) : isSingle ? (
								<SidebarMenuButton
									asChild
									tooltip={item.title}
									className={cn(isActive && "bg-border")}
								>
									<Link
										href={item.url}
										className="flex w-full items-center gap-2"
									>
										{item.icon && (
											<item.icon className={cn(isActive && "text-primary")} />
										)}
										<span>{item.title}</span>
									</Link>
								</SidebarMenuButton>
							) : (
								<>
									<CollapsibleTrigger asChild>
										<SidebarMenuButton tooltip={item.title} isActive={isActive}>
											{item.icon && <item.icon />}

											<span>{item.title}</span>
											{item.items?.length ? (
												<ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
											) : null}
										</SidebarMenuButton>
									</CollapsibleTrigger>
									<CollapsibleContent>
										<SidebarMenuSub>
											{item.items?.map((subItem) => (
												<SidebarMenuSubItem key={subItem.title}>
													<SidebarMenuSubButton
														asChild
														className={cn(isActive && "bg-border")}
													>
														<Link
															href={subItem.url}
															className="flex w-full items-center"
														>
															{subItem.icon ? (
																<span className="mr-2">
																	<subItem.icon
																		className={cn(
																			"h-4 w-4 text-muted-foreground",
																			isActive && "text-primary",
																		)}
																	/>
																</span>
															) : null}
															<span>{subItem.title}</span>
														</Link>
													</SidebarMenuSubButton>
												</SidebarMenuSubItem>
											))}
										</SidebarMenuSub>
									</CollapsibleContent>
								</>
							)}
						</SidebarMenuItem>
					</Collapsible>
				);
			})}
		</>
	);
}

function LogoWrapper() {
	return <SidebarLogo />;
}

function SidebarLogo() {
	const { state } = useSidebar();
	const utils = api.useUtils();
	const { canFetchUserData } = useWalletTapehostSync();
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const {
		data: user,
		isPending: profilePending,
	} = useProtectedTapehostUser();
	const { sessionUserImage } = useTapehostSession();
	const { data: session } = api.user.session.useQuery(undefined, {
		enabled: canFetchUserData,
	});
	const {
		data: organizations,
		refetch,
		isPending: organizationsPending,
	} = api.organization.all.useQuery(undefined, { enabled: canFetchUserData });
	const { mutateAsync: setDefaultOrganization, isPending: isSettingDefault } =
		api.organization.setDefault.useMutation();
	const { mutateAsync: leaveOrganization } =
		api.organization.leave.useMutation();
	const { isMobile } = useSidebar();
	const isCollapsed = state === "collapsed" && !isMobile;
	const { data: activeOrganization } = api.organization.active.useQuery(
		undefined,
		{ enabled: canFetchUserData },
	);
	const { data: haveValidLicense } =
		api.licenseKey.haveValidLicenseKey.useQuery(undefined, {
			enabled: canFetchUserData,
		});

	const { data: invitations, refetch: refetchInvitations } =
		api.user.getInvitations.useQuery(undefined, { enabled: canFetchUserData });
	const { data: teamNotifications } = api.user.getTeamNotifications.useQuery(
		undefined,
		{
			enabled: canFetchUserData,
			refetchInterval: 30_000,
		},
	);

	const userId = session?.user?.id;
	const [notificationsReadAtMs, setNotificationsReadAtMs] = useState(() =>
		userId ? getNotificationsReadAt(userId) : 0,
	);
	const [notificationsMenuOpen, setNotificationsMenuOpen] = useState(false);

	useEffect(() => {
		if (userId) {
			setNotificationsReadAtMs(getNotificationsReadAt(userId));
		}
	}, [userId]);

	const unreadBellCount = useMemo(() => {
		let count = 0;
		for (const invitation of invitations ?? []) {
			if (
				new Date(invitation.createdAt).getTime() > notificationsReadAtMs
			) {
				count++;
			}
		}
		for (const item of teamNotifications ?? []) {
			if (new Date(item.createdAt).getTime() > notificationsReadAtMs) {
				count++;
			}
		}
		return count;
	}, [invitations, teamNotifications, notificationsReadAtMs]);

	const notificationFeed = useMemo(() => {
		type FeedItem =
			| {
					kind: "invitation";
					at: number;
					invitation: NonNullable<typeof invitations>[number];
			  }
			| {
					kind: "team";
					at: number;
					item: NonNullable<typeof teamNotifications>[number];
			  };
		const items: FeedItem[] = [];
		for (const invitation of invitations ?? []) {
			items.push({
				kind: "invitation",
				at: new Date(invitation.createdAt).getTime(),
				invitation,
			});
		}
		for (const item of teamNotifications ?? []) {
			items.push({
				kind: "team",
				at: new Date(item.createdAt).getTime(),
				item,
			});
		}
		items.sort((a, b) => b.at - a.at);
		return items;
	}, [invitations, teamNotifications]);

	const handleNotificationsOpenChange = (open: boolean) => {
		setNotificationsMenuOpen(open);
		if (open && userId) {
			const now = Date.now();
			markNotificationsRead(userId, now);
			setNotificationsReadAtMs(now);
		}
	};

	const [_activeTeam, setActiveTeam] = useState<
		typeof activeOrganization | null
	>(null);
	const [organizationSelectorOpen, setOrganizationSelectorOpen] =
		useState(false);
	const [editingOrganizationId, setEditingOrganizationId] = useState<
		string | null
	>(null);
	const [createOrganizationOpen, setCreateOrganizationOpen] = useState(false);

	useEffect(() => {
		if (activeOrganization) {
			setActiveTeam(activeOrganization);
		}
	}, [activeOrganization]);

	const profile = user?.user;
	const accountAvatarImage = profile?.image ?? sessionUserImage;
	const accountDisplayName = getUserDisplayName(profile);
	const accountAvatarInitials = getFallbackAvatarInitials(accountDisplayName);
	const showAccountInOrgSelector = !activeOrganization;
	const accountHeaderLoading =
		canFetchUserData && showAccountInOrgSelector && profilePending;
	const [leavingOrgId, setLeavingOrgId] = useState<string | null>(null);

	return (
		<>
			<SidebarMenu
					className={cn(
						"flex gap-2",
						isCollapsed ? "flex-col" : "flex-row justify-between items-center",
					)}
				>
					{/* Organization Logo and Selector */}
					<SidebarMenuItem className={"w-full min-w-0"}>
						<Popover
							open={organizationSelectorOpen}
							onOpenChange={setOrganizationSelectorOpen}
						>
							<PopoverTrigger asChild>
								<SidebarMenuButton
									size={isCollapsed ? "sm" : "lg"}
									className={cn(
										"data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground",
										isCollapsed &&
											"flex justify-center items-center p-2 h-10 w-10 mx-auto",
									)}
								>
									<div
										className={cn(
											"flex min-w-0 flex-1 items-center gap-2",
											isCollapsed && "justify-center",
										)}
									>
										{showAccountInOrgSelector ? (
											<UserAccountAvatar
												image={accountAvatarImage}
												initials={accountAvatarInitials}
												alt={accountDisplayName}
												className={cn(
													"shrink-0",
													isCollapsed ? "size-6" : "size-8",
												)}
												fallbackClassName="text-xs"
											/>
										) : (
											<div
												className={cn(
													"flex size-6 shrink-0 items-center justify-center rounded-sm border",
												)}
											>
												<OrganizationLogo
													name={activeOrganization?.name ?? "Organization"}
													logoUrl={activeOrganization?.logo}
													className={cn(
														"transition-all",
														isCollapsed ? "size-4" : "size-5",
													)}
												/>
											</div>
										)}
										<div
											className={cn(
												"flex flex-col items-start min-w-0 flex-1",
												isCollapsed && "hidden",
											)}
										>
											<div className="flex items-center gap-1.5 min-w-0 w-full">
												{accountHeaderLoading ? (
													<Skeleton className="h-4 w-28" />
												) : (
													<TruncateTooltip
														text={
															showAccountInOrgSelector
																? accountDisplayName
																: (activeOrganization?.name ?? "Organization")
														}
														className="text-sm font-medium"
													/>
												)}
												{!showAccountInOrgSelector && haveValidLicense && (
													<Badge variant="blue" className="shrink-0">
														Enterprise
													</Badge>
												)}
											</div>
										</div>
									</div>
									<ChevronsUpDown
										className={cn("ml-auto shrink-0", isCollapsed && "hidden")}
									/>
								</SidebarMenuButton>
							</PopoverTrigger>
							<PopoverContent
								className="w-96 p-0"
								align="start"
								side={isMobile ? "bottom" : "right"}
								sideOffset={4}
							>
								<Command>
									<CommandInput
										placeholder="Search organizations..."
										className="h-9"
									/>
									<CommandList className="max-h-[min(60vh,24rem)]">
										<CommandEmpty>No organizations found.</CommandEmpty>
										<CommandGroup heading="Organizations">
											{organizations?.map((org) => {
												const membership = org.members?.[0];
												const isDefault = membership?.isDefault ?? false;
												const isOrgOwner =
													org.ownerId === session?.user?.id ||
													membership?.role === "owner";
												const canLeaveOrganization =
													!isDefault && !isOrgOwner && !!membership?.id;
												return (
													<CommandItem
														key={org.id}
														value={org.name}
														onSelect={async () => {
															setOrganizationSelectorOpen(false);
															await authClient.organization.setActive({
																organizationId: org.id,
															});
															await utils.organization.active.invalidate();
															await utils.project.invalidate();
															await utils.operatorWallet.invalidate();
															window.location.reload();
														}}
														className="flex items-center justify-between gap-1"
													>
														<div className="flex min-w-0 flex-1 items-center gap-2">
															<div className="flex size-6 shrink-0 items-center justify-center rounded-sm border">
																<OrganizationLogo
																	name={org.name}
																	logoUrl={org.logo}
																	className={cn(
																		"transition-all",
																		state === "collapsed" ? "size-4" : "size-5",
																	)}
																/>
															</div>
															<span className="truncate">{org.name}</span>
														</div>

														<div
															className="flex shrink-0 items-center gap-2"
															onClick={(e) => e.stopPropagation()}
															onKeyDown={(e) => e.stopPropagation()}
														>
															<Button
																variant="ghost"
																size="icon"
																className={cn(
																	"group",
																	isDefault
																		? "hover:bg-yellow-500/10"
																		: "hover:bg-blue-500/10",
																)}
																isLoading={isSettingDefault && !isDefault}
																disabled={isDefault}
																onClick={async (e) => {
																	if (isDefault) return;
																	e.stopPropagation();
																	await setDefaultOrganization({
																		organizationId: org.id,
																	})
																		.then(() => {
																			refetch();
																			toast.success(
																				"Default organization updated",
																			);
																		})
																		.catch((error) => {
																			toast.error(
																				error?.message ||
																					"Error setting default organization",
																			);
																		});
																}}
																title={
																	isDefault
																		? "Default organization"
																		: "Set as default"
																}
															>
																{isDefault ? (
																	<Star
																		fill="#eab308"
																		stroke="#eab308"
																		className="size-4 text-yellow-500"
																	/>
																) : (
																	<Star
																		fill="none"
																		stroke="currentColor"
																		className="size-4 text-gray-400 group-hover:text-blue-500 transition-colors"
																	/>
																)}
															</Button>
															{isOrgOwner ? (
																<Button
																	variant="ghost"
																	size="icon"
																	type="button"
																	className="group hover:bg-blue-500/10"
																	title="Edit organization"
																	onClick={(e) => {
																		e.stopPropagation();
																		setEditingOrganizationId(org.id);
																	}}
																>
																	<PenBoxIcon className="size-3.5 text-primary group-hover:text-blue-500" />
																</Button>
															) : canLeaveOrganization ? (
																<DialogAction
																	title="Leave organization?"
																	description={`You will lose access to ${org.name}. You can rejoin if someone invites you again.`}
																	type="destructive"
																	confirmLabel="Leave"
																	cancelLabel="Stay"
																	onClick={async () => {
																		setLeavingOrgId(org.id);
																		try {
																			await leaveOrganization({
																				organizationId: org.id,
																			});
																			toast.success(`Left ${org.name}`);
																			const { data: nextOrgs } =
																				await refetch();
																			const fallback =
																				nextOrgs?.find(
																					(item) =>
																						item.members?.[0]?.isDefault,
																				) ?? nextOrgs?.[0];
																			if (fallback) {
																				await authClient.organization.setActive(
																					{
																						organizationId: fallback.id,
																					},
																				);
																			}
																			await utils.user.session.invalidate();
																			await utils.organization.active.invalidate();
																			window.location.reload();
																		} catch (error) {
																			toast.error(
																				error instanceof Error
																					? error.message
																					: "Could not leave organization",
																			);
																		} finally {
																			setLeavingOrgId(null);
																		}
																	}}
																>
																	<Button
																		variant="ghost"
																		size="icon"
																		className="group hover:bg-red-500/10"
																		title="Leave organization"
																		isLoading={leavingOrgId === org.id}
																	>
																		<Trash2 className="size-4 text-primary group-hover:text-red-500" />
																	</Button>
																</DialogAction>
															) : null}
														</div>
													</CommandItem>
												);
											})}
										</CommandGroup>
									</CommandList>
									{(user?.role === "owner" ||
										user?.role === "admin" ||
										isCloud) && (
										<div className="border-t p-1">
											<button
												type="button"
												className="flex w-full items-center gap-2 rounded-md p-2 text-left text-sm hover:bg-accent hover:text-accent-foreground"
												onClick={() => {
													setOrganizationSelectorOpen(false);
													setCreateOrganizationOpen(true);
												}}
											>
												<div className="flex size-6 items-center justify-center rounded-md border bg-background">
													<Plus className="size-4" />
												</div>
												<div className="font-medium text-muted-foreground">
													Create organization
												</div>
											</button>
										</div>
									)}
								</Command>
							</PopoverContent>
						</Popover>
					</SidebarMenuItem>

					{/* Notification Bell */}
					<SidebarMenuItem className={cn(isCollapsed && "mt-2")}>
						<DropdownMenu
							open={notificationsMenuOpen}
							onOpenChange={handleNotificationsOpenChange}
						>
							<DropdownMenuTrigger asChild>
								<Button
									variant="ghost"
									size="icon"
									className={cn(
										"relative",
										isCollapsed && "h-8 w-8 p-1.5 mx-auto",
									)}
								>
									<Bell className="size-4" />
									{unreadBellCount > 0 ? (
										<span className="absolute top-0 right-0 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-blue-500 px-1 text-[10px] text-white">
											{unreadBellCount > 9 ? "9+" : unreadBellCount}
										</span>
									) : null}
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent
								align="start"
								side={isMobile ? "bottom" : "right"}
								className="w-80"
							>
								<DropdownMenuLabel>Notifications</DropdownMenuLabel>
								<div className="flex max-h-[min(24rem,60vh)] flex-col gap-2 overflow-y-auto">
									{notificationFeed.length > 0 ? (
										notificationFeed.map((entry) =>
											entry.kind === "invitation" ? (
												<div
													key={`invitation-${entry.invitation.id}`}
													className="flex flex-col gap-2 border-b border-border/60 pb-2 last:border-0"
												>
													<DropdownMenuItem
														className="flex flex-col items-start gap-1 p-3"
														onSelect={(e) => e.preventDefault()}
													>
														<div className="font-medium">
															Invitation to{" "}
															{entry.invitation.organization?.name}
														</div>
														<div className="text-xs text-muted-foreground">
															Role: {entry.invitation.role} · Expires{" "}
															{formatDistanceToNow(
																new Date(entry.invitation.expiresAt),
																{ addSuffix: true },
															)}
														</div>
													</DropdownMenuItem>
													<div className="flex gap-2 px-2 pb-1">
														<DialogAction
															title="Accept Invitation"
															description="Are you sure you want to accept this invitation?"
															type="default"
															onClick={async () => {
																const invitation = entry.invitation;
																try {
																	await acceptOrganizationInvitation(
																		invitation.id,
																		invitation.organizationId,
																	);
																	const orgLabel =
																		invitation.organization?.name ??
																		"the organization";
																	toast.success(`You joined ${orgLabel}`);
																	await refetchInvitations();
																	await refetch();
																	window.location.reload();
																} catch (error) {
																	toast.error(
																		error instanceof Error
																			? error.message
																			: "Error accepting invitation",
																	);
																}
															}}
														>
															<Button
																size="sm"
																variant="secondary"
																className="flex-1"
															>
																Accept
															</Button>
														</DialogAction>
														<DialogAction
															title="Decline Invitation"
															description="You will not join this organization. The inviter can see that the invite was declined."
															type="destructive"
															onClick={async () => {
																try {
																	await rejectOrganizationInvitation(
																		entry.invitation.id,
																	);
																	toast.success("Invitation declined");
																	await refetchInvitations();
																} catch (error) {
																	toast.error(
																		error instanceof Error
																			? error.message
																			: "Error declining invitation",
																	);
																}
															}}
														>
															<Button size="sm" variant="outline" className="flex-1">
																Decline
															</Button>
														</DialogAction>
													</div>
												</div>
											) : (
												<DropdownMenuItem
													key={`team-${entry.item.id}`}
													className="flex flex-col items-start gap-1 py-2"
													onSelect={(e) => e.preventDefault()}
												>
													<span className="text-sm leading-snug">
														{entry.item.message}
													</span>
													<span className="text-xs text-muted-foreground">
														{formatDistanceToNow(new Date(entry.item.createdAt), {
															addSuffix: true,
														})}
													</span>
												</DropdownMenuItem>
											),
										)
									) : (
										<DropdownMenuItem disabled>
											No notifications
										</DropdownMenuItem>
									)}
								</div>
							</DropdownMenuContent>
						</DropdownMenu>
					</SidebarMenuItem>
				</SidebarMenu>
			{editingOrganizationId ? (
				<AddOrganization
					key={editingOrganizationId}
					organizationId={editingOrganizationId}
					open
					hideTrigger
					onOpenChange={(nextOpen) => {
						if (!nextOpen) {
							setEditingOrganizationId(null);
						}
					}}
				/>
			) : null}
			{createOrganizationOpen ? (
				<AddOrganization
					open={createOrganizationOpen}
					hideTrigger
					onOpenChange={setCreateOrganizationOpen}
				/>
			) : null}
		</>
	);
}

function MobileCloser() {
	const pathname = usePathname();
	const { setOpenMobile, isMobile } = useSidebar();

	useEffect(() => {
		if (isMobile) {
			setOpenMobile(false);
		}
	}, [pathname, isMobile, setOpenMobile]);

	return null;
}

export default function Page({ children }: Props) {
	const [defaultOpen, setDefaultOpen] = useState(() => readSidebarOpenFromCookie());

	const pathname = usePathname();
	const { canFetchUserData } = useWalletTapehostSync();
	const { data: auth } = useProtectedTapehostUser();
	const { data: permissions } = api.user.getPermissions.useQuery(undefined, {
		enabled: canFetchUserData,
	});
	const { data: tapehostVersion } = api.settings.getTapehostVersion.useQuery();
	const { data: whitelabeling } = api.whitelabeling.get.useQuery(undefined, {
		staleTime: 5 * 60 * 1000,
		refetchOnWindowFocus: false,
	});

	const isStudioRoute = pathname === "/studio";

	const isProjectArea =
		pathname === "/projects" ||
		pathname === "/projects/new" ||
		pathname?.startsWith("/project/");
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: isServerless } = api.settings.isServerless.useQuery();
	const { data: walletAuthEnabled } = api.settings.isWalletAuthEnabled.useQuery(
		undefined,
		{ staleTime: 60_000 },
	);

	const { home: filteredHome, settings: filteredSettings } =
		createMenuForAuthUser({
			auth,
			permissions,
			isCloud: !!isCloud,
			isServerless: !!isServerless,
			walletAuthEnabled: walletAuthEnabled === true,
			whitelabeling,
		});

	const activeItem =
		findActiveNavItem(filteredHome, pathname) ??
		findActiveNavItem(filteredSettings, pathname);

	return (
		<SidebarProvider
			defaultOpen={defaultOpen}
			open={defaultOpen}
			onOpenChange={(open) => {
				setDefaultOpen(open);

				// biome-ignore lint/suspicious/noDocumentCookie: this sets the cookie to keep the sidebar state.
				document.cookie = `${SIDEBAR_COOKIE_NAME}=${open}`;
			}}
			style={
				{
					"--sidebar-width": "19.5rem",
					"--sidebar-width-mobile": "19.5rem",
				} as React.CSSProperties
			}
		>
			<MobileCloser />
			<Sidebar collapsible="icon" variant="sidebar">
				<SidebarHeader>
					{/* <SidebarMenuButton
						className="group-data-[collapsible=icon]:p-0!"
						size="lg"
					> */}
					<LogoWrapper />
					{/* </SidebarMenuButton> */}
				</SidebarHeader>
				<SidebarContent>
					<SidebarGroup>
						<SidebarMenu>
							<SidebarNavItems items={filteredHome} pathname={pathname} />
						</SidebarMenu>
					</SidebarGroup>
				</SidebarContent>
				<SidebarFooter>
					<SidebarMenu className="flex flex-col gap-2">
						{!isCloud && permissions?.organization.update && (
							<SidebarMenuItem>
								<UpdateServerButton />
							</SidebarMenuItem>
						)}
						<SidebarMenuItem>
							<UserNav />
						</SidebarMenuItem>
						{whitelabeling?.footerText && (
							<div className="px-3 text-xs text-muted-foreground text-center group-data-[collapsible=icon]:hidden">
								{whitelabeling.footerText}
							</div>
						)}
						{tapehostVersion && !isServerless && (
							<div className="px-3 text-xs text-muted-foreground text-center group-data-[collapsible=icon]:hidden">
								Version {tapehostVersion}
							</div>
						)}
					</SidebarMenu>
				</SidebarFooter>
				<SidebarRail />
			</Sidebar>
			<SidebarInset className={cn(isStudioRoute && "h-dvh overflow-hidden")}>
				<OperatorFundingBannerBar />
				{isCloud === true && !isServerless && <TrialBanner />}
				<header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
					<div className="flex w-full items-center justify-between gap-3 px-4">
						<div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
							<SidebarTrigger className="-ml-1 shrink-0" />
							<Separator orientation="vertical" className="mr-2 h-4 shrink-0" />
							{isProjectArea ? (
								<ProjectBreadcrumbNav />
							) : (
								<Breadcrumb>
									<BreadcrumbList>
										<BreadcrumbItem className="block">
											<BreadcrumbLink asChild>
												<Link
													href={activeItem?.url || "/home"}
													className="flex items-center gap-1.5"
												>
													{activeItem?.title}
												</Link>
											</BreadcrumbLink>
										</BreadcrumbItem>
									</BreadcrumbList>
								</Breadcrumb>
							)}
						</div>
						<div className="flex shrink-0 items-center gap-2">
							{!isCloud && <TimeBadge />}
						</div>
					</div>
				</header>

				<div
					className={cn(
						"flex w-full flex-col",
						isStudioRoute
							? "min-h-0 flex-1 overflow-hidden p-0"
							: "p-4 pt-0",
					)}
				>
					{children}
				</div>
			</SidebarInset>
		</SidebarProvider>
	);
}
