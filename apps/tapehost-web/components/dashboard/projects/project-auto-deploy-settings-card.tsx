import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/utils/api";
import {
	ProjectAutoDeploySettings,
	type AutoDeployNetworks,
} from "@/components/dashboard/projects/project-auto-deploy-settings";

type Props = {
	projectId: string;
	autoDeploy: boolean;
	autoDeployTestnet?: boolean | null;
	autoDeployMainnet?: boolean | null;
	autoDeployTarget?: string | null;
};

function resolveNetworks(props: Props): AutoDeployNetworks {
	if (
		props.autoDeployTestnet !== undefined &&
		props.autoDeployTestnet !== null &&
		props.autoDeployMainnet !== undefined &&
		props.autoDeployMainnet !== null
	) {
		return {
			autoDeployTestnet: props.autoDeployTestnet,
			autoDeployMainnet: props.autoDeployMainnet,
		};
	}
	const legacy = props.autoDeployTarget?.trim();
	if (legacy === "mainnet") {
		return { autoDeployTestnet: false, autoDeployMainnet: true };
	}
	if (legacy === "both") {
		return { autoDeployTestnet: true, autoDeployMainnet: true };
	}
	return { autoDeployTestnet: true, autoDeployMainnet: false };
}

type LocalState = {
	autoDeploy: boolean;
	networks: AutoDeployNetworks;
};

export const ProjectAutoDeploySettingsCard = (props: Props) => {
	const { projectId } = props;
	const utils = api.useUtils();
	const updateProject = api.project.update.useMutation();

	const serverAutoDeploy = props.autoDeploy;
	const serverNetworks = resolveNetworks(props);

	const [local, setLocal] = useState<LocalState>(() => ({
		autoDeploy: serverAutoDeploy,
		networks: serverNetworks,
	}));

	useEffect(() => {
		setLocal({
			autoDeploy: serverAutoDeploy,
			networks: serverNetworks,
		});
	}, [
		serverAutoDeploy,
		serverNetworks.autoDeployTestnet,
		serverNetworks.autoDeployMainnet,
	]);

	const persist = async (
		next: LocalState,
		apiPatch: {
			autoDeploy?: boolean;
			autoDeployTestnet?: boolean;
			autoDeployMainnet?: boolean;
		},
	) => {
		const previous = local;
		setLocal(next);
		try {
			await updateProject.mutateAsync({ projectId, ...apiPatch });
			await utils.project.one.invalidate({ projectId });
		} catch (err) {
			setLocal(previous);
			toast.error(
				err instanceof Error
					? err.message
					: "Failed to update deployment settings",
			);
		}
	};

	const onAutoDeployChange = (enabled: boolean) => {
		if (
			enabled &&
			!local.networks.autoDeployTestnet &&
			!local.networks.autoDeployMainnet
		) {
			const networks: AutoDeployNetworks = {
				autoDeployTestnet: true,
				autoDeployMainnet: false,
			};
			void persist(
				{ autoDeploy: true, networks },
				{
					autoDeploy: true,
					autoDeployTestnet: true,
					autoDeployMainnet: false,
				},
			);
			return;
		}
		const next: LocalState = { ...local, autoDeploy: enabled };
		void persist(next, { autoDeploy: enabled });
	};

	const onNetworkChange = (key: keyof AutoDeployNetworks, enabled: boolean) => {
		const networks = { ...local.networks, [key]: enabled };
		if (!networks.autoDeployTestnet && !networks.autoDeployMainnet) {
			const next: LocalState = {
				autoDeploy: false,
				networks: {
					autoDeployTestnet: false,
					autoDeployMainnet: false,
				},
			};
			void persist(next, {
				autoDeploy: false,
				autoDeployTestnet: false,
				autoDeployMainnet: false,
			});
			return;
		}
		const next: LocalState = { autoDeploy: local.autoDeploy, networks };
		void persist(next, { [key]: enabled });
	};

	return (
		<ProjectAutoDeploySettings
			autoDeploy={local.autoDeploy}
			networks={local.networks}
			onAutoDeployChange={onAutoDeployChange}
			onNetworkChange={onNetworkChange}
		/>
	);
};