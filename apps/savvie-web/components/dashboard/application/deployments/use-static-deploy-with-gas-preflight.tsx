import { useCallback, useState } from "react";
import { toast } from "sonner";
import { api } from "@/utils/api";
import {
	gasPreflightAckFromResult,
	shouldBlockDeployWithoutAck,
	type GasPreflightAck,
} from "@/lib/operator-wallet/static-deploy-gas-preflight";
import { DeploymentGasPreflightModal } from "./deployment-gas-preflight-modal";

type DeployFn = (input: {
	applicationId: string;
	title?: string;
	description?: string;
	gasPreflightAck?: GasPreflightAck;
}) => Promise<unknown>;

type Options = {
	applicationId: string;
	enabled: boolean;
	runDeploy: DeployFn;
	onSuccess?: () => void | Promise<void>;
};

export function useStaticDeployWithGasPreflight({
	applicationId,
	enabled,
	runDeploy,
	onSuccess,
}: Options) {
	const preflightMutation = api.deploymentGas.preflight.useMutation();
	const [modalOpen, setModalOpen] = useState(false);
	const [preflight, setPreflight] = useState<
		Awaited<ReturnType<typeof preflightMutation.mutateAsync>> | null
	>(null);
	const [pendingTitle, setPendingTitle] = useState<string | undefined>();
	const [pendingDescription, setPendingDescription] = useState<
		string | undefined
	>();

	const runPreflightAndMaybeDeploy = useCallback(
		async (opts?: { title?: string; description?: string }) => {
			if (!enabled) {
				await runDeploy({ applicationId, ...opts });
				await onSuccess?.();
				return;
			}

			setPendingTitle(opts?.title);
			setPendingDescription(opts?.description);

			try {
				const result = await preflightMutation.mutateAsync({
					applicationId,
				});

				if (result.estimate.status === "unavailable") {
					toast.error(
						"Gas estimate unavailable. Try again before deploying.",
					);
					return;
				}

				if (!shouldBlockDeployWithoutAck(result)) {
					await runDeploy({ applicationId, ...opts });
					await onSuccess?.();
					return;
				}

				setPreflight(result);
				setModalOpen(true);
			} catch (error) {
				toast.error(
					error instanceof Error
						? error.message
						: "Deployment gas preflight failed",
				);
			}
		},
		[applicationId, enabled, onSuccess, preflightMutation, runDeploy],
	);

	const proceedDespiteWarning = useCallback(async () => {
		if (!preflight || preflight.estimate.status !== "ok") {
			return;
		}
		try {
			const ack = gasPreflightAckFromResult(preflight);
			await runDeploy({
				applicationId,
				title: pendingTitle,
				description: pendingDescription,
				gasPreflightAck: ack,
			});
			setModalOpen(false);
			setPreflight(null);
			await onSuccess?.();
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Failed to start deployment",
			);
		}
	}, [
		applicationId,
		onSuccess,
		pendingDescription,
		pendingTitle,
		preflight,
		runDeploy,
	]);

	const modal = (
		<DeploymentGasPreflightModal
			open={modalOpen}
			onOpenChange={setModalOpen}
			preflight={preflight}
			loading={preflightMutation.isPending}
			onProceedAnyway={() => void proceedDespiteWarning()}
			onTopUp={() => setModalOpen(false)}
		/>
	);

	return {
		runPreflightAndMaybeDeploy,
		modal,
		isPreflighting: preflightMutation.isPending,
	};
}