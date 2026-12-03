export type DeploymentJob = {
	projectId: string;
	titleLog: string;
	descriptionLog: string;
	type: "deploy" | "redeploy";
	applicationType: "project";
	gasPreflightAck?: {
		estimateDigest: string;
		proceedDespiteLowBalance: boolean;
	};
	networkProfile?: "operator-testnet-1952" | "operator-mainnet-fork";
};