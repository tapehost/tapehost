import { format } from "date-fns";
import { Loader2, MoreHorizontal, Trash2, UserMinus, Users } from "lucide-react";
import { toast } from "sonner";
import { AlertBlock } from "@/components/shared/alert-block";
import { DialogAction } from "@/components/shared/dialog-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { betterAuthErrorMessage } from "@/lib/auth/better-auth-error";
import { authClient } from "@/lib/auth-client";
import { api } from "@/utils/api";

export const ShowUsers = () => {
	const { data: isCloud } = api.settings.isCloud.useQuery();
	const { data: isServerless } = api.settings.isServerless.useQuery();
	const { data, isPending, refetch } = api.user.all.useQuery();
	const { mutateAsync, isPending: isRemoving } = api.user.remove.useMutation();
	const { data: permissions } = api.user.getPermissions.useQuery();
	const { data: auth } = api.user.get.useQuery();
	const utils = api.useUtils();
	const { data: session } = api.user.session.useQuery();
	const { data: activeOrganization } = api.organization.active.useQuery();

	const showActionsColumn =
		auth?.role === "owner" || (!isServerless && auth?.role === "admin");

	return (
		<section className="overflow-hidden rounded-xl border bg-background">
			<header className="flex flex-col gap-1 border-b border-border/60 px-4 py-4 sm:px-5">
				<h2 className="flex items-center gap-2 text-base font-semibold tracking-tight">
					<Users className="size-5 text-muted-foreground" />
					{isServerless ? "Members" : "Users"}
				</h2>
				<p className="text-sm text-muted-foreground">
					{isServerless
						? "People in this organization. Actions depend on your role."
						: "Add your users to your Tapehost account."}
				</p>
			</header>
			<div className="px-4 py-4 sm:px-5 sm:py-5">
						{isPending ? (
							<div className="flex flex-row gap-2 items-center justify-center text-sm text-muted-foreground min-h-[25vh]">
								<span>Loading...</span>
								<Loader2 className="animate-spin size-4" />
							</div>
						) : (
							<>
								{data?.length === 0 ? (
									<div className="flex flex-col items-center gap-3  min-h-[25vh] justify-center">
										<Users className="size-8 self-center text-muted-foreground" />
										<span className="text-base text-muted-foreground">
											Invite users to your Tapehost account
										</span>
									</div>
								) : (
									<div className="flex flex-col gap-4  min-h-[25vh]">
										<Table>
											<TableHeader>
												<TableRow>
													<TableHead className="w-[100px]">Email</TableHead>
													<TableHead className="text-center">Role</TableHead>
													{!isServerless ? (
														<TableHead className="text-center">2FA</TableHead>
													) : null}

													<TableHead className="text-center">
														Created At
													</TableHead>
													{showActionsColumn ? (
														<TableHead className="text-right">Actions</TableHead>
													) : null}
												</TableRow>
											</TableHeader>
											<TableBody>
												{data?.map((member) => {
													const currentUserRole = data?.find(
														(m) => m.user.id === session?.user?.id,
													)?.role;

													const isStaticAdminOrOwner =
														member.role === "owner" || member.role === "admin";
													const canDeleteMember =
														permissions?.member.delete ?? false;

													// Self-hosted: "Delete User" removes the user entirely
													// Cloud: "Unlink User" removes from the organization only
													const canRemove =
														member.role !== "owner" &&
														member.user.id !== session?.user?.id &&
														(currentUserRole === "owner" ||
															(currentUserRole === "admin" &&
																member.role !== "admin") ||
															(canDeleteMember && !isStaticAdminOrOwner));

													const canDelete = canRemove && !isCloud;
													const canUnlink = canRemove && !!isCloud;

													const hasAnyAction = canDelete || canUnlink;

													return (
														<TableRow key={member.id}>
															<TableCell className="w-[100px]">
																{member.user.email}
																{member.user.id === session?.user?.id && (
																	<span className="text-muted-foreground ml-1">
																		(You)
																	</span>
																)}
															</TableCell>
															<TableCell className="text-center">
																<Badge
																	variant={
																		member.role === "owner"
																			? "default"
																			: "secondary"
																	}
																>
																	{member.role}
																</Badge>
															</TableCell>
															{!isServerless ? (
																<TableCell className="text-center">
																	{member.user.twoFactorEnabled
																		? "Enabled"
																		: "Disabled"}
																</TableCell>
															) : null}
															<TableCell className="text-center">
																<span className="text-sm text-muted-foreground">
																	{format(new Date(member.createdAt), "PPpp")}
																</span>
															</TableCell>

															{showActionsColumn ? (
															<TableCell className="text-right">
																{hasAnyAction ? (
																	<DropdownMenu>
																		<DropdownMenuTrigger asChild>
																			<Button
																				variant="outline"
																				size="sm"
																				className="size-8 p-0 data-[state=open]:bg-muted"
																			>
																				<span className="sr-only">
																					Member actions
																				</span>
																				<MoreHorizontal className="size-4" />
																			</Button>
																		</DropdownMenuTrigger>
																		<DropdownMenuContent
																			align="end"
																			className="w-52"
																		>
																			{canDelete ? (
																				<DialogAction
																					title="Remove member"
																					description="Permanently delete this user account? This cannot be undone."
																					type="destructive"
																					disabled={isRemoving}
																					onClick={async () => {
																						await mutateAsync({
																							userId: member.user.id,
																						})
																							.then(() => {
																								toast.success(
																									"User deleted successfully",
																								);
																								refetch();
																							})
																							.catch((err) => {
																								toast.error(
																									err?.message ||
																										"Error deleting user",
																								);
																							});
																					}}
																				>
																					<DropdownMenuItem
																						variant="destructive"
																						className="gap-2"
																						onSelect={(e) =>
																							e.preventDefault()
																						}
																					>
																						<Trash2 className="size-4" />
																						Delete account
																					</DropdownMenuItem>
																				</DialogAction>
																			) : null}

																			{canUnlink ? (
																				<DialogAction
																					title="Remove from organization"
																					description="Remove this member from the organization? Their account stays active."
																					type="destructive"
																					disabled={isRemoving}
																					onClick={async () => {
																						if (!isCloud) {
																							const orgCount =
																								await utils.user.checkUserOrganizations.fetch(
																									{
																										userId: member.user.id,
																									},
																								);

																							if (orgCount === 1) {
																								await mutateAsync({
																									userId: member.user.id,
																								})
																									.then(() => {
																										toast.success(
																											"User deleted successfully",
																										);
																										refetch();
																									})
																									.catch(() => {
																										toast.error(
																											"Error deleting user",
																										);
																									});
																								return;
																							}
																						}

																						const { error } =
																							await authClient.organization.removeMember(
																								{
																									memberIdOrEmail:
																										member.id,
																									organizationId:
																										activeOrganization?.id,
																								},
																							);

																						if (!error) {
																							toast.success(
																								"Member removed from organization",
																							);
																							refetch();
																						} else {
																							toast.error(
																								betterAuthErrorMessage(
																									error,
																									"Error removing member",
																								),
																							);
																						}
																					}}
																				>
																					<DropdownMenuItem
																						variant="destructive"
																						className="gap-2"
																						onSelect={(e) =>
																							e.preventDefault()
																						}
																					>
																						<UserMinus className="size-4" />
																						Remove from org
																					</DropdownMenuItem>
																				</DialogAction>
																			) : null}
																		</DropdownMenuContent>
																	</DropdownMenu>
																) : (
																	<span className="text-xs text-muted-foreground">
																		—
																	</span>
																)}
															</TableCell>
															) : null}
														</TableRow>
													);
												})}
											</TableBody>
										</Table>
									</div>
								)}
							</>
						)}
			</div>
		</section>
	);
};
