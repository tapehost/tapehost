"use client";

import { LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { api } from "@/utils/api";

type Props = {
	organizationId: string;
	organizationName: string;
	isOwner: boolean;
	isLoading?: boolean;
	onCompleted: () => Promise<void>;
};

export function LeaveOrganizationDialog({
	organizationId,
	organizationName,
	isOwner,
	isLoading = false,
	onCompleted,
}: Props) {
	const [open, setOpen] = useState(false);
	const [newOwnerUserId, setNewOwnerUserId] = useState("");
	const [isSubmitting, setIsSubmitting] = useState(false);

	const { mutateAsync: leaveOrganization } =
		api.organization.leave.useMutation();

	const { data: successors, isPending: successorsPending } =
		api.organization.leaveSuccessors.useQuery(
			{ organizationId },
			{ enabled: open && isOwner },
		);

	const hasSuccessors = (successors?.length ?? 0) > 0;
	const ownerNeedsTransfer = isOwner && hasSuccessors;

	useEffect(() => {
		if (!open) {
			setNewOwnerUserId("");
			return;
		}
		const first = successors?.[0]?.userId;
		if (first && !newOwnerUserId) {
			setNewOwnerUserId(first);
		}
	}, [open, successors, newOwnerUserId]);

	const handleLeave = async () => {
		if (ownerNeedsTransfer && !newOwnerUserId) {
			toast.error("Select a member to transfer ownership to");
			return;
		}
		setIsSubmitting(true);
		try {
			await leaveOrganization({
				organizationId,
				newOwnerUserId: ownerNeedsTransfer ? newOwnerUserId : undefined,
			});
			toast.success(
				isOwner && !hasSuccessors
					? `Deleted ${organizationName}`
					: `Left ${organizationName}`,
			);
			setOpen(false);
			await onCompleted();
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Could not leave organization",
			);
		} finally {
			setIsSubmitting(false);
		}
	};

	const description = ownerNeedsTransfer ? (
		<>
			Choose who will own <strong>{organizationName}</strong> after you leave.
			They will be notified. You will lose access to this organization.
		</>
	) : isOwner ? (
		<>
			You are the only member. Leaving will{" "}
			<strong>permanently delete</strong> {organizationName} and its projects.
			This cannot be undone.
		</>
	) : (
		<>
			You will lose access to {organizationName}. You can rejoin if someone
			invites you again.
		</>
	);

	const confirmLabel = isOwner
		? hasSuccessors
			? "Transfer and leave"
			: "Delete and leave"
		: "Leave";

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					type="button"
					className="group hover:bg-red-500/10"
					title="Leave organization"
					isLoading={isLoading}
					onClick={(e) => e.stopPropagation()}
				>
					<LogOut className="size-4 text-primary group-hover:text-red-500" />
				</Button>
			</DialogTrigger>
			<DialogContent onClick={(e) => e.stopPropagation()}>
				<DialogHeader>
					<DialogTitle>
						{isOwner && !hasSuccessors
							? "Delete organization?"
							: "Leave organization?"}
					</DialogTitle>
					<DialogDescription asChild>
						<div className="text-sm text-muted-foreground">{description}</div>
					</DialogDescription>
				</DialogHeader>

				{ownerNeedsTransfer ? (
					<div className="space-y-2">
						<p className="text-sm font-medium">New owner</p>
						<Select
							value={newOwnerUserId}
							onValueChange={setNewOwnerUserId}
							disabled={successorsPending || isSubmitting}
						>
							<SelectTrigger>
								<SelectValue placeholder="Select a member" />
							</SelectTrigger>
							<SelectContent>
								{successors?.map((member) => (
									<SelectItem key={member.userId} value={member.userId}>
										{member.label}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				) : null}

				<DialogFooter>
					<Button
						type="button"
						variant="outline"
						disabled={isSubmitting}
						onClick={() => setOpen(false)}
					>
						Stay
					</Button>
					<Button
						type="button"
						variant="destructive"
						disabled={
							isSubmitting ||
							(ownerNeedsTransfer && (successorsPending || !newOwnerUserId))
						}
						isLoading={isSubmitting}
						onClick={handleLeave}
					>
						{confirmLabel}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}