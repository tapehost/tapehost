import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/utils/api";
import {
	gasPreflightAckFromResult,
	shouldBlockDeployWithoutAck,
	type GasPreflightAck,
} from "@/lib/operator-wallet/static-deploy-gas-preflight";
import {
	readStoredDeployNetwork,
	writeStoredDeployNetwork,
} from "@/lib/deployment-network-storage";
import { DeploymentGasPreflightModal } from "./deployment-gas-preflight-modal";
import {
	DeploymentNetworkModal,
	type DeployableNetworkProfile,
} from "./deployment-network-modal";

type DeployFn = (input: {
	applicationId?: string;
	projectId?: string;
	title?: string;
	description?: string;
	gasPreflightAck?: GasPreflightAck;
	networkProfile?: DeployableNetworkProfile;
}) => Promise<unknown>;

type Options = {
	applicationId?: string;
	projectId?: string;
	enabled: boolean;
	runDeploy: DeployFn;
	onSuccess?: () => void | Promise<void>;
	/** When redeploying, default the network picker to this profile */
	defaultNetworkProfile?: DeployableNetworkProfile | null;
};

export function useStaticDeployWithGasPreflight({
	applicationId,
	projectId,
	enabled,
	runDeploy,
	onSuccess,
	defaultNetworkProfile,
}: Options) {
	const deployUnitId = projectId ?? applicationId;
	if (!deployUnitId) {
		throw new Error("useStaticDeployWithGasPreflight requires projectId or applicationId");
	}
	const preflightMutation = api.deploymentGas.preflight.useMutation();
	const { data: networkOptions } = api.deployment.listDeploymentNetworks.useQuery(
		undefined,
		{ enabled },
	);
	const [networkModalOpen, setNetworkModalOpen] = useState(false);
	const [gasModalOpen, setGasModalOpen] = useState(false);
	const [preflight, setPreflight] = useState<
		Awaited<ReturnType<typeof preflightMutation.mutateAsync>> | null
	>(null);
	const [pendingTitle, setPendingTitle] = useState<string | undefined>();
	const [pendingDescription, setPendingDescription] = useState<
		string | undefined
	>();
	const [selectedNetwork, setSelectedNetwork] =
		useState<DeployableNetworkProfile>("operator-testnet-1952");

	useEffect(() => {
		const allowed = new Set(
			(networkOptions ?? []).map((opt) => opt.networkProfile),
		);
		const stored = readStoredDeployNetwork(deployUnitId);
		const preferred =
			defaultNetworkProfile ?? stored ?? ("operator-testnet-1952" as DeployableNetworkProfile);
		if (allowed.size > 0 && !allowed.has(preferred)) {
			const sole = networkOptions![0]!.networkProfile as DeployableNetworkProfile;
			setSelectedNetwork(sole);
			return;
		}
		setSelectedNetwork(preferred);
	}, [defaultNetworkProfile, deployUnitId, networkOptions]);

	const runPreflightForNetwork = useCallback(
		async (networkProfile: DeployableNetworkProfile, opts?: {
			title?: string;
			description?: string;
		}) => {
			try {
				const result = await preflightMutation.mutateAsync(
					projectId
						? { projectId, networkProfile }
						: { applicationId: applicationId!, networkProfile },
				);

				if (result.estimate.status === "unavailable") {
					toast.error(
						"Gas estimate unavailable. Try again before deploying.",
					);
					return;
				}

				if (!shouldBlockDeployWithoutAck(result)) {
					await runDeploy(
						projectId
							? { projectId, networkProfile, ...opts }
							: { applicationId: applicationId!, networkProfile, ...opts },
					);
					await onSuccess?.();
					return;
				}

				setPreflight(result);
				setGasModalOpen(true);
			} catch (error) {
				toast.error(
					error instanceof Error
						? error.message
						: "Deployment gas preflight failed",
				);
			}
		},
		[applicationId, onSuccess, preflightMutation, projectId, runDeploy],
	);

	const runPreflightAndMaybeDeploy = useCallback(
		async (opts?: { title?: string; description?: string }) => {
			if (!enabled) {
				await runDeploy(
					projectId ? { projectId, ...opts } : { applicationId: applicationId!, ...opts },
				);
				await onSuccess?.();
				return;
			}

			setPendingTitle(opts?.title);
			setPendingDescription(opts?.description);

			if (!networkOptions || networkOptions.length <= 1) {
				const profile = selectedNetwork;
				writeStoredDeployNetwork(deployUnitId, profile);
				await runPreflightForNetwork(profile, opts);
				return;
			}

			setNetworkModalOpen(true);
		},
		[
			applicationId,
			deployUnitId,
			enabled,
			projectId,
			networkOptions,
			onSuccess,
			runDeploy,
			runPreflightForNetwork,
			selectedNetwork,
		],
	);

	const confirmNetwork = useCallback(async () => {
		writeStoredDeployNetwork(deployUnitId, selectedNetwork);
		setNetworkModalOpen(false);
		await runPreflightForNetwork(selectedNetwork, {
			title: pendingTitle,
			description: pendingDescription,
		});
	}, [
		deployUnitId,
		pendingDescription,
		pendingTitle,
		runPreflightForNetwork,
		selectedNetwork,
	]);

	const proceedDespiteWarning = useCallback(async () => {
		if (!preflight || preflight.estimate.status !== "ok") {
			return;
		}
		try {
			const ack = gasPreflightAckFromResult(preflight);
			await runDeploy(
				projectId
					? {
							projectId,
							title: pendingTitle,
							description: pendingDescription,
							gasPreflightAck: ack,
							networkProfile: selectedNetwork,
						}
					: {
							applicationId: applicationId!,
							title: pendingTitle,
							description: pendingDescription,
							gasPreflightAck: ack,
							networkProfile: selectedNetwork,
						},
			);
			setGasModalOpen(false);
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
		projectId,
		pendingTitle,
		preflight,
		runDeploy,
		selectedNetwork,
	]);

	const modal = (
		<>
			<DeploymentNetworkModal
				open={networkModalOpen}
				onOpenChange={setNetworkModalOpen}
				options={networkOptions ?? []}
				selected={selectedNetwork}
				onSelect={setSelectedNetwork}
				onConfirm={() => void confirmNetwork()}
				loading={preflightMutation.isPending}
			/>
			<DeploymentGasPreflightModal
				open={gasModalOpen}
				onOpenChange={setGasModalOpen}
				preflight={preflight}
				loading={preflightMutation.isPending}
				onProceedAnyway={() => void proceedDespiteWarning()}
				onTopUp={() => setGasModalOpen(false)}
			/>
		</>
	);

	return {
		runPreflightAndMaybeDeploy,
		modal,
		isPreflighting: preflightMutation.isPending,
	};
}