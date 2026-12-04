import { findDeploymentById } from "@tapehost/server/services/deployment";
import { findProjectById } from "@tapehost/server/services/project";
import { exportStudioSandboxZip } from "./studio-sandbox-export";
import { stagedCliZipExists, writeStagedCliZip } from "./cli-source-staging";

/** Ensures a staged zip exists on this API instance (serverless-safe for Studio). */
export async function ensureStagedDeploymentZip(deploymentId: string) {
	if (await stagedCliZipExists(deploymentId)) {
		return;
	}
	const deployment = await findDeploymentById(deploymentId);
	if (!deployment.projectId) {
		throw new Error("Deployment not found");
	}
	const project = await findProjectById(deployment.projectId);
	if (project.sourceType !== "studio") {
		throw new Error("CLI source upload missing for this deployment");
	}
	const zip = await exportStudioSandboxZip({
		userId: project.ownerUserId,
		organizationId: project.organizationId,
		projectId: deployment.projectId,
	});
	await writeStagedCliZip(deploymentId, zip);
}