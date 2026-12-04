import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useStaticDeployWithGasPreflight } from "@/components/dashboard/application/deployments/use-static-deploy-with-gas-preflight";
import { api } from "@/utils/api";

type Props = {
	projectId: string;
	onComplete: (result: { deploymentStarted: boolean }) => void;
};

/**
 * Runs the same gas preflight + deploy flow as the project configuration tab,
 * after a new project has been created and GitHub settings saved.
 */
export const ServerlessProjectFirstDeployPreflight = ({
	projectId,
	onComplete,
}: Props) => {
	const utils = api.useUtils();
	const { data: isServerless } = api.settings.isServerless.useQuery();
	const { data: project, isPending: projectLoading } = api.project.one.useQuery(
		{ projectId },
		{ enabled: !!projectId },
	);
	const deployProject = api.project.deploy.useMutation();
	const startedRef = useRef(false);

	const { runPreflightAndMaybeDeploy, modal } = useStaticDeployWithGasPreflight({
		projectId,
		enabled: isServerless === true && project?.buildType === "static",
		runDeploy: (input) =>
			deployProject.mutateAsync({
				projectId: input.projectId!,
				title: input.title,
				description: input.description,
				gasPreflightAck: input.gasPreflightAck,
				networkProfile: input.networkProfile,
			}),
		onSuccess: async () => {
			toast.success("Deployment started");
			await utils.deployment.allByProject.invalidate({ projectId });
			onComplete({ deploymentStarted: true });
		},
		onDeployFlowCancelled: () => {
			onComplete({ deploymentStarted: false });
		},
	});

	useEffect(() => {
		if (projectLoading || !project || startedRef.current) {
			return;
		}
		startedRef.current = true;
		void runPreflightAndMaybeDeploy();
	}, [project, projectLoading, runPreflightAndMaybeDeploy]);

	return modal;
};