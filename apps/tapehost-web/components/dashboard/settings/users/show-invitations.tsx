import copy from "copy-to-clipboard";
import { format, isPast } from "date-fns";
import { Loader2, Mail, MoreHorizontal, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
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
import { authClient } from "@/lib/auth-client";
import { api } from "@/utils/api";
import { AddInvitation } from "./add-invitation";

export const ShowInvitations = () => {
	const { data, isPending, refetch } =
		api.organization.allInvitations.useQuery();

	const { mutateAsync: removeInvitation } =
		api.organization.removeInvitation.useMutation();

	return (
		<section className="overflow-hidden rounded-xl border bg-background">
			<header className="flex flex-col gap-1 border-b border-border/60 px-4 py-4 sm:px-5 sm:flex-row sm:items-center sm:justify-between">
				<div className="flex flex-col gap-1">
					<h2 className="flex items-center gap-2 text-base font-semibold tracking-tight">
						<Mail className="size-5 text-muted-foreground" />
						Invitations
					</h2>
					<p className="text-sm text-muted-foreground">
						Pending invites and declines. Accepted members appear in Members
						only.
					</p>
				</div>
				{!isPending && (data?.length ?? 0) > 0 ? (
					<div className="mt-3 shrink-0 sm:mt-0">
						<AddInvitation />
					</div>
				) : null}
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
											Invite users to your organization
										</span>
										<AddInvitation />
									</div>
								) : (
									<div className="flex flex-col gap-4 min-h-[12vh]">
										<Table>
											<TableHeader>
												<TableRow>
													<TableHead className="w-[100px]">Email</TableHead>
													<TableHead className="text-center">Role</TableHead>
													<TableHead className="text-center">Status</TableHead>
													<TableHead className="text-center">
														Expires At
													</TableHead>
													<TableHead className="text-right">Actions</TableHead>
												</TableRow>
											</TableHeader>
											<TableBody>
												{data?.map((invitation) => {
													const isExpired = isPast(
														new Date(invitation.expiresAt),
													);
													return (
														<TableRow key={invitation.id}>
															<TableCell className="w-[100px]">
																{invitation.email}
															</TableCell>
															<TableCell className="text-center">
																<Badge
																	variant={
																		invitation.role === "owner"
																			? "default"
																			: "secondary"
																	}
																>
																	{invitation.role}
																</Badge>
															</TableCell>
															<TableCell className="text-center">
																<Badge
																	variant={
																		invitation.status === "pending"
																			? "secondary"
																			: invitation.status === "rejected"
																				? "destructive"
																				: "outline"
																	}
																>
																	{invitation.status === "rejected"
																		? "Declined"
																		: invitation.status}
																</Badge>
															</TableCell>
															<TableCell className="text-center">
																{format(new Date(invitation.expiresAt), "PPpp")}{" "}
																{isExpired ? (
																	<span className="text-muted-foreground">
																		(Expired)
																	</span>
																) : null}
															</TableCell>

															<TableCell className="text-right">
																<DropdownMenu>
																	<DropdownMenuTrigger asChild>
																		<Button
																			variant="outline"
																			size="sm"
																			className="size-8 p-0 data-[state=open]:bg-muted"
																		>
																			<span className="sr-only">
																				Invitation actions
																			</span>
																			<MoreHorizontal className="size-4" />
																		</Button>
																	</DropdownMenuTrigger>
																	<DropdownMenuContent
																		align="end"
																		className="w-48"
																	>
																		{invitation.status === "pending" && !isExpired ? (
																			<>
																				<DropdownMenuItem
																					className="w-full cursor-pointer"
																					onSelect={() => {
																						copy(
																							`${origin}/invitation?token=${invitation.id}`,
																						);
																						toast.success(
																							"Invitation Copied to clipboard",
																						);
																					}}
																				>
																					Copy Invitation
																				</DropdownMenuItem>
																				<DropdownMenuItem
																					className="w-full cursor-pointer"
																					onSelect={async () => {
																						const result =
																							await authClient.organization.cancelInvitation(
																								{
																									invitationId: invitation.id,
																								},
																							);

																						if (result.error) {
																							toast.error(result.error.message);
																						} else {
																							toast.success("Invitation canceled");
																							refetch();
																						}
																					}}
																				>
																					Cancel Invitation
																				</DropdownMenuItem>
																			</>
																		) : null}
																		{invitation.status === "pending" && !isExpired ? (
																			<DropdownMenuSeparator />
																		) : null}
																		<DropdownMenuItem
																			variant="destructive"
																			onSelect={async () => {
																				await removeInvitation({
																					invitationId: invitation.id,
																				}).then(() => {
																					refetch();
																					toast.success("Invitation removed");
																				});
																			}}
																		>
																			Remove Invitation
																		</DropdownMenuItem>
																	</DropdownMenuContent>
																</DropdownMenu>
															</TableCell>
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
