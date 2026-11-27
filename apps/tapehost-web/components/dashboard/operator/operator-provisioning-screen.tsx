import { Loader2, Shield } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";

type Props = {
	busy: boolean;
	errorMessage: string | null;
	supportReference: string | null;
	onRetry: () => void;
};

export const OperatorProvisioningScreen = ({
	busy,
	errorMessage,
	supportReference,
	onRetry,
}: Props) => {
	return (
		<div className="flex min-h-svh w-full items-center justify-center bg-background p-6">
			<Card className="w-full max-w-md">
				<CardHeader className="space-y-2 text-center">
					<div className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted">
						{busy ? (
							<Loader2 className="size-6 animate-spin text-muted-foreground" />
						) : (
							<Shield className="size-6 text-muted-foreground" />
						)}
					</div>
					<CardTitle>Preparing your publishing wallet</CardTitle>
					<CardDescription>
						Your personal publishing wallet is being set up. This only takes a
						moment.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					{errorMessage ? (
						<Alert variant="destructive">
							<AlertTitle>Could not finish setup</AlertTitle>
							<AlertDescription className="space-y-2">
								<p>{errorMessage}</p>
								{supportReference ? (
									<p className="font-mono text-xs text-muted-foreground">
										Reference: {supportReference}
									</p>
								) : null}
							</AlertDescription>
						</Alert>
					) : (
						<p className="text-center text-sm text-muted-foreground">
							{busy ? "Please keep this tab open…" : "Waiting to start…"}
						</p>
					)}
					{errorMessage ? (
						<Button
							type="button"
							className="w-full"
							disabled={busy}
							onClick={onRetry}
						>
							{busy ? (
								<Loader2 className="mr-2 size-4 animate-spin" />
							) : null}
							Try again
						</Button>
					) : null}
				</CardContent>
			</Card>
		</div>
	);
};