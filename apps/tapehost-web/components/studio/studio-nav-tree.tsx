"use client";

import { useState } from "react";
import { useRouter } from "next/router";
import { toast } from "sonner";
import {
	ChevronRight,
	Folder,
	FolderOpen,
	MessageSquare,
	Plus,
} from "lucide-react";
import {
	SidebarMenuSub,
	SidebarMenuSubButton,
	SidebarMenuSubItem,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { api } from "@/utils/api";

/** Studio projects as folders with their chats, shown under the Studio nav item. */
export function StudioNavTree() {
	const router = useRouter();
	const utils = api.useUtils();
	const { data: sessions } = api.studio.list.useQuery();
	const createChat = api.studio.createChat.useMutation();
	const projectId =
		typeof router.query.project === "string" ? router.query.project : null;
	const chatId =
		typeof router.query.chat === "string" ? router.query.chat : null;
	const [expanded, setExpanded] = useState<Record<string, boolean>>({});

	const openStudio = (pid?: string, cid?: string) => {
		const query = pid ? { project: pid, ...(cid && { chat: cid }) } : {};
		void router.push({ pathname: "/studio", query });
	};

	const newChatInProject = async (pid: string) => {
		try {
			const created = await createChat.mutateAsync({
				projectId: pid,
				title: "New chat",
			});
			await utils.studio.list.invalidate();
			setExpanded((prev) => ({ ...prev, [pid]: true }));
			openStudio(pid, created.id);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Could not create chat");
		}
	};

	return (
				<SidebarMenuSub>
					<SidebarMenuSubItem>
						<SidebarMenuSubButton asChild>
							<button type="button" onClick={() => openStudio()}>
								<Plus className="size-3.5 shrink-0" />
								<span>New project</span>
							</button>
						</SidebarMenuSubButton>
					</SidebarMenuSubItem>
					{(sessions ?? []).map((session) => {
						const isCurrent = session.projectId === projectId;
						const activeChatId =
							chatId ?? (isCurrent ? session.chats[0]?.id : undefined);
						const isExpanded = expanded[session.projectId] ?? isCurrent;
						return (
							<SidebarMenuSubItem key={session.projectId}>
								<div className="flex items-center gap-1">
									<SidebarMenuSubButton
										asChild
										isActive={isCurrent}
										className="min-w-0 flex-1"
									>
										<button
											type="button"
											onClick={() =>
												setExpanded((prev) => ({
													...prev,
													[session.projectId]: !isExpanded,
												}))
											}
										>
											<ChevronRight
												className={cn(
													"size-3.5 shrink-0 transition-transform",
													isExpanded && "rotate-90",
												)}
											/>
											{isExpanded ? (
												<FolderOpen className="size-3.5 shrink-0" />
											) : (
												<Folder className="size-3.5 shrink-0" />
											)}
											<span className="truncate">{session.name}</span>
										</button>
									</SidebarMenuSubButton>
									<button
										type="button"
										title="New chat in this project"
										onClick={() => void newChatInProject(session.projectId)}
										className="shrink-0 rounded-md p-1 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
									>
										<Plus className="size-3.5" />
									</button>
								</div>

								{isExpanded ? (
									<SidebarMenuSub className="mx-0 border-l-0 px-0 pl-2">
										{session.chats.length === 0 ? (
											<SidebarMenuSubItem>
												<SidebarMenuSubButton asChild isActive={isCurrent}>
													<button
														type="button"
														onClick={() => openStudio(session.projectId)}
													>
														<MessageSquare className="size-3 shrink-0" />
														<span className="truncate">Open project</span>
													</button>
												</SidebarMenuSubButton>
											</SidebarMenuSubItem>
										) : (
											session.chats.map((chat) => (
												<SidebarMenuSubItem key={chat.id}>
											<SidebarMenuSubButton
												asChild
												isActive={isCurrent && chat.id === activeChatId}
											>
														<button
															type="button"
															onClick={() =>
																openStudio(session.projectId, chat.id)
															}
														>
															<MessageSquare className="size-3 shrink-0" />
															<span className="truncate">{chat.title}</span>
														</button>
													</SidebarMenuSubButton>
												</SidebarMenuSubItem>
											))
										)}
									</SidebarMenuSub>
								) : null}
							</SidebarMenuSubItem>
						);
					})}
				</SidebarMenuSub>
	);
}
