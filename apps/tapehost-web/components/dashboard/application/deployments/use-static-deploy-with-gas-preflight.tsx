import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "@/utils/api";
import {
	gasPreflightAckFromResult,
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
	/** User closed the network or cost modal without starting deploy */
	onDeployFlowCancelled?: () => void;
	/** When redeploying, default the network picker to this profile */
	defaultNetworkProfile?: DeployableNetworkProfile | null;
};

export function useStaticDeployWithGasPreflight({
	applicationId,
	projectId,
	enabled,
	runDeploy,
	onSuccess,
	onDeployFlowCancelled,
	defaultNetworkProfile,
}: Options) {
	// Studio mounts this before a project exists; starting a deploy without one throws below.
	const deployUnitId = projectId ?? applicationId ?? "";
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
	const [isDeploying, setIsDeploying] = useState(false);
	const closingAfterDeployRef = useRef(false);
	const networkConfirmedRef = useRef(false);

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
					onDeployFlowCancelled?.();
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
				onDeployFlowCancelled?.();
			}
		},
		[applicationId, onDeployFlowCancelled, preflightMutation, projectId],
	);

	const runPreflightAndMaybeDeploy = useCallback(
		async (opts?: { title?: string; description?: string }) => {
			if (!deployUnitId) {
				throw new Error("Deploy requires projectId or applicationId");
			}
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
		networkConfirmedRef.current = true;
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

	const confirmDeploy = useCallback(async () => {
		if (isDeploying || !preflight || preflight.estimate.status !== "ok") {
			return;
		}
		setIsDeploying(true);
		try {
			const ack = gasPreflightAckFromResult(preflight, {
				proceedDespiteLowBalance: false,
			});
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
			closingAfterDeployRef.current = true;
			setGasModalOpen(false);
			setPreflight(null);
			await onSuccess?.();
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Failed to start deployment",
			);
		} finally {
			setIsDeploying(false);
		}
	}, [
		applicationId,
		isDeploying,
		onSuccess,
		pendingDescription,
		pendingTitle,
		preflight,
		projectId,
		runDeploy,
		selectedNetwork,
	]);

	const proceedDespiteWarning = useCallback(async () => {
		if (isDeploying || !preflight || preflight.estimate.status !== "ok") {
			return;
		}
		setIsDeploying(true);
		try {
			const ack = gasPreflightAckFromResult(preflight, {
				proceedDespiteLowBalance: true,
			});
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
			closingAfterDeployRef.current = true;
			setGasModalOpen(false);
			setPreflight(null);
			await onSuccess?.();
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "Failed to start deployment",
			);
		} finally {
			setIsDeploying(false);
		}
	}, [
		applicationId,
		isDeploying,
		onSuccess,
		pendingDescription,
		projectId,
		pendingTitle,
		preflight,
		runDeploy,
		selectedNetwork,
	]);

	const modalBusy = preflightMutation.isPending || isDeploying;

	const handleNetworkModalOpenChange = useCallback(
		(open: boolean) => {
			setNetworkModalOpen(open);
			if (!open) {
				if (networkConfirmedRef.current) {
					networkConfirmedRef.current = false;
					return;
				}
				if (!gasModalOpen && !closingAfterDeployRef.current && !isDeploying) {
					onDeployFlowCancelled?.();
				}
			}
		},
		[gasModalOpen, isDeploying, onDeployFlowCancelled],
	);

	const handleGasModalOpenChange = useCallback(
		(open: boolean) => {
			setGasModalOpen(open);
			if (!open) {
				if (closingAfterDeployRef.current) {
					closingAfterDeployRef.current = false;
					return;
				}
				if (!isDeploying) {
					onDeployFlowCancelled?.();
				}
			}
		},
		[isDeploying, onDeployFlowCancelled],
	);

	const modal = (
		<>
			<DeploymentNetworkModal
				open={networkModalOpen}
				onOpenChange={handleNetworkModalOpenChange}
				options={networkOptions ?? []}
				selected={selectedNetwork}
				onSelect={setSelectedNetwork}
				onConfirm={() => void confirmNetwork()}
				loading={modalBusy}
			/>
			<DeploymentGasPreflightModal
				open={gasModalOpen}
				onOpenChange={handleGasModalOpenChange}
				preflight={preflight}
				loading={modalBusy}
				onConfirm={() => void confirmDeploy()}
				onProceedAnyway={() => void proceedDespiteWarning()}
				onTopUp={() => handleGasModalOpenChange(false)}
			/>
		</>
	);

	return {
		runPreflightAndMaybeDeploy,
		modal,
		isPreflighting: preflightMutation.isPending,
		isDeploying,
	};
}