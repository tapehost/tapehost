import { findProjectDeployUnit } from "@tapehost/server/services/project";
import { findDeploymentById } from "@tapehost/server/services/deployment";
import {
	buildServerlessStaticSpec,
	prepareServerlessStaticSource,
} from "../utils/tapehost-build/deploy-static";
import type { TapehostBuildJobSpec } from "../utils/tapehost-build/types";
import type { DeploymentJob } from "./queue-types";

export type ServerlessBuildPlan = {
	projectId: string;
	deploymentId: string;
	spec: TapehostBuildJobSpec;
	sourceDirPath: string;
};

export const buildServerlessBuildPlan = async (
	job: DeploymentJob,
	deploymentId: string,
	appendLog: (msg: string) => Promise<void>,
): Promise<ServerlessBuildPlan> => {
	if (job.applicationType === "project") {
		const unit = await findProjectDeployUnit(job.projectId);
		if (unit.buildType !== "static") {
			throw new Error(
				`Serverless builds require buildType=static (got ${unit.buildType})`,
			);
		}
		const deployment = await findDeploymentById(deploymentId);
		await appendLog("Starting static build → DeWEB publish");
		const sourceDirPath = await prepareServerlessStaticSource(
			unit,
			deploymentId,
			appendLog,
		);
		const spec = buildServerlessStaticSpec(
			unit,
			deployment.deploymentId,
			sourceDirPath,
			job.networkProfile,
		);
		return {
			projectId: job.projectId,
			deploymentId: deployment.deploymentId,
			spec,
			sourceDirPath,
		};
	}

	if (job.applicationType !== "application") {
		throw new Error(
			`Serverless builds support project or application jobs (got ${job.applicationType})`,
		);
	}

	const { findApplicationById } = await import("@tapehost/server/services/application");
	const application = await findApplicationById(job.applicationId);
	if (application.buildType !== "static") {
		throw new Error(
			`Serverless builds require buildType=static (got ${application.buildType})`,
		);
	}
	const deployment = await findDeploymentById(deploymentId);
	await appendLog("Starting static build → DeWEB publish");
	const sourceDirPath = await prepareServerlessStaticSource(
		application,
		deploymentId,
		appendLog,
	);
	const spec = buildServerlessStaticSpec(
		application,
		deployment.deploymentId,
		sourceDirPath,
		job.applicationType === "application" ? job.networkProfile : undefined,
	);
	return {
		projectId: application.environment.projectId,
		deploymentId: deployment.deploymentId,
		spec,
		sourceDirPath,
	};
};