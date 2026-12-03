import copy from "copy-to-clipboard";
import { Check, Copy, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { type LogLine, parseLogs } from "../../docker/logs/utils";
import { VirtualLogList } from "../../docker/logs/virtual-log-list";
import { api } from "@/utils/api";

interface Props {
	logPath: string | null;
	open: boolean;
	onClose: () => void;
	serverId?: string;
	errorMessage?: string;
	deploymentId?: string;
}
export const ShowDeployment = ({
	logPath,
	open,
	onClose,
	serverId,
	errorMessage,
	deploymentId,
}: Props) => {
	const [data, setData] = useState("");
	const [showExtraLogs, setShowExtraLogs] = useState(false);
	const [filteredLogs, setFilteredLogs] = useState<LogLine[]>([]);
	const wsRef = useRef<WebSocket | null>(null);
	const [copied, setCopied] = useState(false);
	const [streamError, setStreamError] = useState<string | null>(null);
	const [afterSeq, setAfterSeq] = useState(0);
	const { data: isServerless } = api.settings.isServerless.useQuery();
	const usePoll = Boolean(
		open &&
			deploymentId &&
			(isServerless === true || logPath?.startsWith("db://")),
	);

	const poll = api.deployment.pollLogs.useQuery(
		{ deploymentId: deploymentId ?? "", afterSeq },
		{
			enabled: usePoll,
			refetchInterval: (query) => {
				const status = query.state.data?.status;
				if (
					status === "done" ||
					status === "error" ||
					status === "cancelled"
				) {
					return false;
				}
				return 1500;
			},
		},
	);

	useEffect(() => {
		if (!open) return;
		setData("");
		setAfterSeq(0);
		setStreamError(null);
	}, [open, deploymentId, logPath]);

	useEffect(() => {
		if (!usePoll) return;
		if (poll.isError) {
			setStreamError(poll.error.message);
			return;
		}
		const lines = poll.data?.lines ?? [];
		if (lines.length === 0) return;
		setData((current) => `${current}${lines.map((l) => l.chunk).join("\n")}\n`);
		setAfterSeq((prev) => poll.data?.lastSeq ?? prev);
	}, [poll.data, poll.isError, poll.error, usePoll]);

	useEffect(() => {
		if (!open || !logPath || usePoll) return;

		setData("");
		setStreamError(null);
		const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";

		const wsUrl = `${protocol}//${window.location.host}/listen-deployment?logPath=${encodeURIComponent(logPath)}${serverId ? `&serverId=${encodeURIComponent(serverId)}` : ""}`;
		const ws = new WebSocket(wsUrl);
		wsRef.current = ws;

		ws.onmessage = (e) => {
			setData((currentData) => currentData + e.data);
		};

		ws.onerror = (error) => {
			console.error("WebSocket error: ", error);
			setStreamError("Could not load deployment logs (connection error).");
		};

		ws.onclose = (ev) => {
			if (ev.code !== 1000 && ev.reason) {
				setStreamError(ev.reason);
			} else if (ev.code === 4000) {
				setStreamError(ev.reason || "Invalid deployment log path.");
			} else if (ev.code === 4003) {
				setStreamError("Not authorized to view this deployment log.");
			}
			wsRef.current = null;
		};

		return () => {
			if (wsRef.current?.readyState === WebSocket.OPEN) {
				ws.close();
				wsRef.current = null;
			}
		};
	}, [logPath, open, usePoll, serverId]);

	useEffect(() => {
		const logs = parseLogs(data);
		let filteredLogsResult = logs;
		if (serverId) {
			let hideSubsequentLogs = false;
			filteredLogsResult = logs.filter((log) => {
				if (
					log.message.includes(
						"===================================EXTRA LOGS============================================",
					)
				) {
					hideSubsequentLogs = true;
					return showExtraLogs;
				}
				return showExtraLogs ? true : !hideSubsequentLogs;
			});
		}

		setFilteredLogs(filteredLogsResult);
	}, [data, showExtraLogs]);

	const handleCopy = () => {
		const logContent = filteredLogs
			.map(({ timestamp, message }: LogLine) =>
				`${timestamp?.toISOString() || ""} ${message}`.trim(),
			)
			.join("\n");

		const success = copy(logContent);
		if (success) {
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		}
	};

	const optionalErrors = parseLogs(errorMessage || "");

	return (
		<Dialog
			open={open}
			onOpenChange={(e) => {
				onClose();
				if (!e) {
					setData("");
				}

				if (wsRef.current) {
					if (wsRef.current.readyState === WebSocket.OPEN) {
						wsRef.current.close();
					}
				}
			}}
		>
			<DialogContent className={"sm:max-w-5xl"}>
				<DialogHeader>
					<DialogTitle>Deployment</DialogTitle>
					<DialogDescription className="flex items-center gap-2">
						<span className="flex items-center gap-2">
							See all the details of this deployment |{" "}
							<Badge variant="blank" className="text-xs tabular-nums">
								{filteredLogs.length} lines
							</Badge>
						</span>

						<Button
							variant="outline"
							size="sm"
							className="h-7"
							onClick={handleCopy}
							disabled={filteredLogs.length === 0}
						>
							{copied ? (
								<Check className="h-3.5 w-3.5" />
							) : (
								<Copy className="h-3.5 w-3.5" />
							)}
						</Button>

						{serverId && (
							<div className="flex items-center space-x-2">
								<Checkbox
									id="show-extra-logs"
									checked={showExtraLogs}
									onCheckedChange={(checked) =>
										setShowExtraLogs(checked as boolean)
									}
								/>
								<label
									htmlFor="show-extra-logs"
									className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
								>
									Show Extra Logs
								</label>
							</div>
						)}
					</DialogDescription>
					{errorMessage?.trim() ? (
						<p className="text-sm text-destructive whitespace-pre-wrap rounded-md border border-destructive/30 bg-destructive/5 p-3">
							{errorMessage.trim()}
						</p>
					) : null}
				</DialogHeader>

				<VirtualLogList
					logs={
						filteredLogs.length > 0
							? filteredLogs
							: streamError
								? [{ message: streamError, rawTimestamp: "" }]
								: optionalErrors
					}
					noTimestamp
					className="h-[720px] bg-background"
				>
					<div className="flex justify-center items-center h-full text-muted-foreground">
						{streamError ? (
							<span className="text-sm text-destructive px-4 text-center">
								{streamError}
							</span>
						) : (
							<Loader2 className="h-6 w-6 animate-spin" />
						)}
					</div>
				</VirtualLogList>
			</DialogContent>
		</Dialog>
	);
};
