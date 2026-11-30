type DeployJob =
	| {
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
	  }
	| {
			applicationId: string;
			titleLog: string;
			descriptionLog: string;
			server?: boolean;
			type: "deploy" | "redeploy";
			applicationType: "application";
			serverId?: string;
			gasPreflightAck?: {
				estimateDigest: string;
				proceedDespiteLowBalance: boolean;
			};
			networkProfile?: "operator-testnet-1952" | "operator-mainnet-fork";
	  }
	| {
			composeId: string;
			titleLog: string;
			descriptionLog: string;
			server?: boolean;
			type: "deploy" | "redeploy";
			applicationType: "compose";
			serverId?: string;
			freshVolumes?: boolean;
	  }
	| {
			applicationId: string;
			titleLog: string;
			descriptionLog: string;
			server?: boolean;
			type: "deploy" | "redeploy";
			applicationType: "application-preview";
			previewDeploymentId: string;
			serverId?: string;
	  };

export type DeploymentJob = DeployJob;
