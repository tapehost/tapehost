import fs from "node:fs/promises";
import path from "node:path";
import { docker } from "@tapehost/server/constants";
import { IS_SERVERLESS } from "@tapehost/server/runtime/serverless";
import { db } from "@tapehost/server/db";
import {
	type apiCreateApplication,
	applications,
	buildAppName,
} from "@tapehost/server/db/schema";
import { getAdvancedStats } from "@tapehost/server/monitoring/utils";
import {
	getBuildCommand,
	mechanizeDockerContainer,
} from "@tapehost/server/utils/builders";
import { sendBuildErrorNotifications } from "@tapehost/server/utils/notifications/build-error";
import { getBuildErrorMessage } from "@tapehost/server/utils/notifications/build-error-message";
import { sendBuildSuccessNotifications } from "@tapehost/server/utils/notifications/build-success";
import {
	execAsync,
	execAsyncRemote,
} from "@tapehost/server/utils/process/execAsync";
import { cloneBitbucketRepository } from "@tapehost/server/utils/providers/bitbucket";
import { buildRemoteDocker } from "@tapehost/server/utils/providers/docker";
import {
	cloneGitRepository,
	getGitCommitInfo,
	getGitCommitInfoFromDir,
} from "@tapehost/server/utils/providers/git";
import { normalizeDeploymentNetworkProfile } from "@tapehost/server/lib/deweb-publish/deployment-networks";
import type { DeploymentJob } from "../queues/queue-types";
import { cloneGiteaRepository } from "@tapehost/server/utils/providers/gitea";
import { cloneGithubRepository } from "@tapehost/server/utils/providers/github";
import { cloneGitlabRepository } from "@tapehost/server/utils/providers/gitlab";
import { createTraefikConfig } from "@tapehost/server/utils/traefik/application";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import type { z } from "zod";
import { DeploymentCancelledError } from "../queues/deployment-cancelled-error";
import { formatDeployError } from "../utils/format-deploy-error";
import {
	buildServerlessStaticSpec,
	prepareServerlessStaticSource,
	publishStaticBundleToDeweb,
	runServerlessStaticBuild,
} from "../utils/tapehost-build/deploy-static";
import { getTapehostUrl } from "./admin";
import {
	createDeployment,
	createDeploymentPreview,
	findDeploymentById,
	updateDeployment,
	updateDeploymentStatus,
	writeDeploymentErrorLog,
} from "./deployment";
import { type Domain, getDomainHost } from "./domain";
import {
	createPreviewDeploymentComment,
	getIssueComment,
	issueCommentExists,
	updateIssueComment,
} from "./github";
import { generateApplyPatchesCommand } from "./patch";
import {
	findPreviewDeploymentById,
	updatePreviewDeployment,
} from "./preview-deployment";
import { validUniqueServerAppName } from "./project";
export type Application = typeof applications.$inferSelect;

export const createApplication = async (
	input: z.infer<typeof apiCreateApplication>,
) => {
	const appName = buildAppName("app", input.appName);

	const valid = await validUniqueServerAppName(appName);
	if (!valid) {
		throw new TRPCError({
			code: "CONFLICT",
			message: "Application with this 'AppName' already exists",
		});
	}

	return await db.transaction(async (tx) => {
		const newApplication = await tx
			.insert(applications)
			.values({
				...input,
				appName,
			})
			.returning()
			.then((value) => value[0]);

		if (!newApplication) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "Error creating the application",
			});
		}

		const { IS_SERVERLESS } = await import("../runtime/serverless");
		if (process.env.NODE_ENV === "development" && !IS_SERVERLESS) {
			createTraefikConfig(newApplication.appName);
		}

		return newApplication;
	});
};

export const findApplicationById = async (applicationId: string) => {
	const application = await db.query.applications.findFirst({
		where: eq(applications.applicationId, applicationId),
		with: {
			environment: { with: { project: true } },
			domains: true,
			...(IS_SERVERLESS
				? {}
				: {
						deployments: true,
						previewDeployments: true,
					}),
			mounts: true,
			redirects: true,
			security: true,
			ports: true,
			gitlab: {
				columns: { secret: false, accessToken: false, refreshToken: false },
			},
			github: {
				columns: {
					githubClientSecret: false,
					githubPrivateKey: false,
					githubWebhookSecret: false,
				},
			},
			bitbucket: { columns: { appPassword: false, apiToken: false } },
			gitea: {
				columns: {
					clientSecret: false,
					accessToken: false,
					refreshToken: false,
				},
			},
			...(IS_SERVERLESS ? {} : { server: true }),
			registry: { columns: { password: false } },
			buildRegistry: { columns: { password: false } },
			rollbackRegistry: { columns: { password: false } },
		},
	});
	if (!application) {
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "Application not found",
		});
	}
	return application;
};

export const findApplicationByName = async (appName: string) => {
	const application = await db.query.applications.findFirst({
		where: eq(applications.appName, appName),
	});

	return application;
};

export const updateApplication = async (
	applicationId: string,
	applicationData: Partial<Application>,
) => {
	const { appName, ...rest } = applicationData;
	const application = await db
		.update(applications)
		.set({
			...rest,
		})
		.where(eq(applications.applicationId, applicationId))
		.returning();

	return application[0];
};

export const updateApplicationStatus = async (
	applicationId: string,
	applicationStatus: Application["applicationStatus"],
) => {
	const application = await db
		.update(applications)
		.set({
			applicationStatus: applicationStatus,
		})
		.where(eq(applications.applicationId, applicationId))
		.returning();

	return application;
};

export const executeServerlessStaticBuildForDeployment = async ({
	applicationId,
	deploymentId,
	queueId,
	titleLog,
	descriptionLog,
	gasPreflightAck,
	networkProfile,
	job,
}: {
	applicationId: string;
	deploymentId: string;
	queueId: string;
	titleLog: string;
	descriptionLog: string;
	gasPreflightAck?: {
		estimateDigest: string;
		proceedDespiteLowBalance: boolean;
	};
	networkProfile?: string;
	job: DeploymentJob;
}) => {
	const application = await findApplicationById(applicationId);
	if (application.buildType !== "static") {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: `Serverless builds use tapehost-build for buildType=static (this app is ${application.buildType}).`,
		});
	}

	const buildLink = `${await getTapehostUrl()}/dashboard/project/${application.environment.projectId}/environment/${application.environmentId}/services/application/${application.applicationId}?tab=deployments`;
	const deployment = await findDeploymentById(deploymentId);
	const resolvedNetworkProfile = normalizeDeploymentNetworkProfile(
		networkProfile ?? deployment.targetNetworkProfile,
	);
	if (!deployment.targetNetworkProfile) {
		await updateDeployment(deploymentId, {
			targetNetworkProfile: resolvedNetworkProfile,
		});
	}
	const { appendDeploymentLogLine } = await import(
		"../queues/deployment-logs.js"
	);
	const appendLog = async (msg: string) => {
		await appendDeploymentLogLine(
			deploymentId,
			deployment.logPath,
			msg,
		);
	};
	const assertNotCancelled = async () => {
		const current = await findDeploymentById(deploymentId);
		if (current?.status === "cancelled") {
			throw new DeploymentCancelledError();
		}
	};

	try {
		await assertNotCancelled();
		await updateApplicationStatus(applicationId, "running");
		const { buildServerlessBuildPlan } = await import(
			"../queues/serverless-build-plan"
		);
		const plan = await buildServerlessBuildPlan(job, deploymentId, appendLog);
		const spec = plan.spec;
		const sourceDir = plan.sourceDirPath;
		if (application.sourceType === "github") {
			const commitInfo = await getGitCommitInfoFromDir(sourceDir);
			if (commitInfo) {
				await updateDeployment(deploymentId, {
					sourceCommitSha: commitInfo.hash,
					sourceCommitMessage: commitInfo.message,
					title: commitInfo.message,
					description: `Commit: ${commitInfo.hash}`,
				});
			}
		} else if (application.sourceType === "cli") {
			await updateDeployment(deploymentId, {
				title: "tapehost deploy",
				description: "Deployed via tapehost CLI",
			});
		} else if (application.sourceType === "studio") {
			await updateDeployment(deploymentId, {
				title: "Studio publish",
				description: "Published from Studio",
			});
		}
		const buildResult = await runServerlessStaticBuild(spec, appendLog);
		if (application.sourceType === "cli") {
			const { removeStagedCliZip } = await import("./cli-source-staging.js");
			await removeStagedCliZip(deploymentId);
		}
		await assertNotCancelled();
		const { resolveCustomerUserIdForApplication } = await import(
			"@tapehost/server/lib/operator-wallet/customer-resolution"
		);
		const customerUserId = await resolveCustomerUserIdForApplication(
			applicationId,
		);
		const publishResult = await publishStaticBundleToDeweb(
			buildResult.bundleRef,
			deployment.deploymentId,
			appendLog,
			{
				applicationId,
				queueId,
				customerUserId,
				gasPreflightAck,
				networkProfile: resolvedNetworkProfile,
			},
		);
		await appendLog(
			`Deployment complete — on-chain container ${publishResult.container} (token #${publishResult.tokenId})`,
		);
		try {
			const { recordDeploymentGasOutcome } = await import(
				"@tapehost/server/lib/operator-publishing/deployment-gas-record"
			);
			const { runDeploymentGasPreflight } = await import(
				"@tapehost/server/lib/operator-publishing/deployment-gas-preflight"
			);
			const { OperatorWalletCustomerService } = await import(
				"@tapehost/server/lib/operator-wallet/customer-service"
			);
			const { loadArtifactFilesFromDeploymentManifest } = await import(
				"@tapehost/server/lib/operator-publishing/load-build-manifest"
			);
			const customerService = new OperatorWalletCustomerService();
			const files =
				(await loadArtifactFilesFromDeploymentManifest(deploymentId)) ??
				undefined;
			const postPublish = await runDeploymentGasPreflight({
				applicationId,
				deploymentId: deployment.deploymentId,
				customerUserId,
				customerService,
				files,
				networkProfile: resolvedNetworkProfile,
			});
			await recordDeploymentGasOutcome({
				applicationId,
				deploymentId: deployment.deploymentId,
				customerUserId,
				phase: publishResult.partialFailure
					? "failed_partial"
					: "completed",
				estimate: postPublish.estimate,
				balanceBeforeWei: postPublish.balance?.balanceWei ?? null,
				txHashes: publishResult.transactionHashes,
				failureReason: publishResult.partialFailure
					? "publish returned partialFailure"
					: undefined,
			});
		} catch (recordError) {
			console.error("deployment gas outcome record failed", recordError);
		}
		await assertNotCancelled();
		await updateDeploymentStatus(deployment.deploymentId, "done");
		await updateApplicationStatus(applicationId, "done");
		try {
			const { dewebPublishSnapshot } = await import(
				"../utils/tapehost-build/deweb-snapshot"
			);
			await updateDeployment(deployment.deploymentId, {
				dewebPublish: dewebPublishSnapshot(publishResult),
			});
		} catch (metaError) {
			const msg =
				metaError instanceof Error ? metaError.message : String(metaError);
			await appendLog(`Note: on-chain metadata not saved (${msg})`);
		}
		try {
			await sendBuildSuccessNotifications({
				projectName: application.environment.project.name,
				applicationName: application.name,
				applicationType: "application",
				buildLink,
				organizationId: application.environment.project.organizationId,
				domains: application.domains,
				environmentName: application.environment.name,
			});
		} catch (notifyError) {
			console.error("build success notification failed", notifyError);
		}
	} catch (error) {
		if (error instanceof DeploymentCancelledError) {
			throw error;
		}
		const current = await findDeploymentById(deploymentId);
		if (current?.status === "cancelled") {
			throw new DeploymentCancelledError();
		}
		const errorMessage = formatDeployError(error);
		await appendLog(`--- deployment failed ---`);
		for (const line of errorMessage.split("\n")) {
			await appendLog(line);
		}
		await writeDeploymentErrorLog(deployment, null, error);
		await updateDeploymentStatus(deployment.deploymentId, "error");
		await updateApplicationStatus(applicationId, "error");
		try {
			const { resolveCustomerUserIdForApplication } = await import(
				"@tapehost/server/lib/operator-wallet/customer-resolution"
			);
			const { recordDeploymentGasOutcome } = await import(
				"@tapehost/server/lib/operator-publishing/deployment-gas-record"
			);
			const customerUserId = await resolveCustomerUserIdForApplication(
				applicationId,
			);
			await recordDeploymentGasOutcome({
				applicationId,
				deploymentId: deployment.deploymentId,
				customerUserId,
				phase: "failed_partial",
				failureReason: errorMessage.slice(0, 2000),
			});
		} catch (recordError) {
			console.error("deployment gas failure record failed", recordError);
		}
		await sendBuildErrorNotifications({
			projectName: application.environment.project.name,
			applicationName: application.name,
			applicationType: "application",
			errorMessage,
			buildLink,
			organizationId: application.environment.project.organizationId,
		});
		throw error;
	}
	return true;
};

export const executeServerlessProjectStaticBuild = async ({
	projectId,
	deploymentId,
	queueId,
	titleLog: _titleLog,
	descriptionLog: _descriptionLog,
	gasPreflightAck,
	networkProfile,
	job,
}: {
	projectId: string;
	deploymentId: string;
	queueId: string;
	titleLog: string;
	descriptionLog: string;
	gasPreflightAck?: {
		estimateDigest: string;
		proceedDespiteLowBalance: boolean;
	};
	networkProfile?: string;
	job: DeploymentJob;
}) => {
	const { findProjectById, findProjectDeployUnit, updateProjectStatus } =
		await import("@tapehost/server/services/project");
	const project = await findProjectById(projectId);
	if (project.buildType !== "static") {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: `Serverless builds use tapehost-build for buildType=static (this project is ${project.buildType}).`,
		});
	}

	const buildLink = `${await getTapehostUrl()}/project/${projectId}?tab=deployments`;
	const deployment = await findDeploymentById(deploymentId);
	const resolvedNetworkProfile = normalizeDeploymentNetworkProfile(
		networkProfile ?? deployment.targetNetworkProfile,
	);
	if (!deployment.targetNetworkProfile) {
		await updateDeployment(deploymentId, {
			targetNetworkProfile: resolvedNetworkProfile,
		});
	}
	const { appendDeploymentLogLine } = await import("../queues/deployment-logs.js");
	const appendLog = async (msg: string) => {
		await appendDeploymentLogLine(deploymentId, deployment.logPath, msg);
	};
	const assertNotCancelled = async () => {
		const current = await findDeploymentById(deploymentId);
		if (current?.status === "cancelled") {
			throw new DeploymentCancelledError();
		}
	};

	try {
		await assertNotCancelled();
		await updateProjectStatus(projectId, "running");
		const { buildServerlessBuildPlan } = await import(
			"../queues/serverless-build-plan"
		);
		const plan = await buildServerlessBuildPlan(job, deploymentId, appendLog);
		const spec = plan.spec;
		const sourceDir = plan.sourceDirPath;
		const unit = await findProjectDeployUnit(projectId);
		if (unit.sourceType === "github") {
			const commitInfo = await getGitCommitInfoFromDir(sourceDir);
			if (commitInfo) {
				await updateDeployment(deploymentId, {
					sourceCommitSha: commitInfo.hash,
					sourceCommitMessage: commitInfo.message,
					title: commitInfo.message,
					description: `Commit: ${commitInfo.hash}`,
				});
			}
		} else if (unit.sourceType === "cli") {
			await updateDeployment(deploymentId, {
				title: "tapehost deploy",
				description: "Deployed via tapehost CLI",
			});
		} else if (unit.sourceType === "studio") {
			await updateDeployment(deploymentId, {
				title: "Studio publish",
				description: "Published from Studio",
			});
		}
		const buildResult = await runServerlessStaticBuild(spec, appendLog);
		if (unit.sourceType === "cli" || unit.sourceType === "studio") {
			const { removeStagedCliZip } = await import("./cli-source-staging.js");
			await removeStagedCliZip(deploymentId);
		}
		await assertNotCancelled();
		const { resolveCustomerUserIdForProject } = await import(
			"@tapehost/server/lib/operator-wallet/customer-resolution"
		);
		const customerUserId = await resolveCustomerUserIdForProject(projectId);
		const publishResult = await publishStaticBundleToDeweb(
			buildResult.bundleRef,
			deployment.deploymentId,
			appendLog,
			{
				projectId,
				queueId,
				customerUserId,
				gasPreflightAck,
				networkProfile: resolvedNetworkProfile,
			},
		);
		await appendLog(
			`Deployment complete — on-chain container ${publishResult.container} (token #${publishResult.tokenId})`,
		);
		try {
			const { recordDeploymentGasOutcome } = await import(
				"@tapehost/server/lib/operator-publishing/deployment-gas-record"
			);
			const { runDeploymentGasPreflight } = await import(
				"@tapehost/server/lib/operator-publishing/deployment-gas-preflight"
			);
			const { OperatorWalletCustomerService } = await import(
				"@tapehost/server/lib/operator-wallet/customer-service"
			);
			const { loadArtifactFilesFromDeploymentManifest } = await import(
				"@tapehost/server/lib/operator-publishing/load-build-manifest"
			);
			const customerService = new OperatorWalletCustomerService();
			const files =
				(await loadArtifactFilesFromDeploymentManifest(deploymentId)) ??
				undefined;
			const postPublish = await runDeploymentGasPreflight({
				applicationId: projectId,
				projectId,
				deploymentId: deployment.deploymentId,
				customerUserId,
				customerService,
				files,
				networkProfile: resolvedNetworkProfile,
			});
			await recordDeploymentGasOutcome({
				applicationId: projectId,
				deploymentId: deployment.deploymentId,
				customerUserId,
				phase: publishResult.partialFailure ? "failed_partial" : "completed",
				estimate: postPublish.estimate,
				balanceBeforeWei: postPublish.balance?.balanceWei ?? null,
				txHashes: publishResult.transactionHashes,
				failureReason: publishResult.partialFailure
					? "publish returned partialFailure"
					: undefined,
			});
		} catch (recordError) {
			console.error("deployment gas outcome record failed", recordError);
		}
		await assertNotCancelled();
		await updateDeploymentStatus(deployment.deploymentId, "done");
		await updateProjectStatus(projectId, "done");
		try {
			const { dewebPublishSnapshot } = await import(
				"../utils/tapehost-build/deweb-snapshot"
			);
			await updateDeployment(deployment.deploymentId, {
				dewebPublish: dewebPublishSnapshot(publishResult),
			});
		} catch (metaError) {
			const msg =
				metaError instanceof Error ? metaError.message : String(metaError);
			await appendLog(`Note: on-chain metadata not saved (${msg})`);
		}
		try {
			await sendBuildSuccessNotifications({
				projectName: project.name,
				applicationName: project.name,
				applicationType: "application",
				buildLink,
				organizationId: project.organizationId,
				domains: [],
				environmentName: "production",
			});
		} catch (notifyError) {
			console.error("build success notification failed", notifyError);
		}
	} catch (error) {
		if (error instanceof DeploymentCancelledError) {
			throw error;
		}
		const current = await findDeploymentById(deploymentId);
		if (current?.status === "cancelled") {
			throw new DeploymentCancelledError();
		}
		const errorMessage = formatDeployError(error);
		await appendLog(`--- deployment failed ---`);
		for (const line of errorMessage.split("\n")) {
			await appendLog(line);
		}
		await writeDeploymentErrorLog(deployment, null, error);
		await updateDeploymentStatus(deployment.deploymentId, "error");
		const { updateProjectStatus } = await import("@tapehost/server/services/project");
		await updateProjectStatus(projectId, "error");
		await sendBuildErrorNotifications({
			projectName: project.name,
			applicationName: project.name,
			applicationType: "application",
			errorMessage,
			buildLink,
			organizationId: project.organizationId,
		});
		throw error;
	}
	return true;
};

export const deployApplication = async ({
	applicationId,
	titleLog = "Manual deployment",
	descriptionLog = "",
}: {
	applicationId: string;
	titleLog: string;
	descriptionLog: string;
}) => {
	if (IS_SERVERLESS) {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message:
				"Serverless deployApplication must be run via the Postgres deployment worker (enqueue from API).",
		});
	}
	const application = await findApplicationById(applicationId);
	const serverId = application.buildServerId || application.serverId;
	const applicationEntity = {
		...application,
		serverId: serverId,
	};

	const buildLink = `${await getTapehostUrl()}/dashboard/project/${application.environment.projectId}/environment/${application.environmentId}/services/application/${application.applicationId}?tab=deployments`;
	const deployment = await createDeployment({
		applicationId: applicationId,
		title: titleLog,
		description: descriptionLog,
	});

	try {
		let command = "set -e;";
		if (application.sourceType === "github") {
			command += await cloneGithubRepository(applicationEntity);
		} else if (application.sourceType === "gitlab") {
			command += await cloneGitlabRepository(applicationEntity);
		} else if (application.sourceType === "gitea") {
			command += await cloneGiteaRepository(applicationEntity);
		} else if (application.sourceType === "bitbucket") {
			command += await cloneBitbucketRepository(applicationEntity);
		} else if (application.sourceType === "git") {
			command += await cloneGitRepository(applicationEntity);
		} else if (application.sourceType === "docker") {
			command += await buildRemoteDocker(application);
		}

		if (application.sourceType !== "docker") {
			command += await generateApplyPatchesCommand({
				id: application.applicationId,
				type: "application",
				serverId,
			});
		}

		command += await getBuildCommand(application);

		const commandWithLog = `(${command}) >> ${deployment.logPath} 2>&1`;
		if (serverId) {
			await execAsyncRemote(serverId, commandWithLog);
		} else {
			await execAsync(commandWithLog);
		}

		await mechanizeDockerContainer(application);
		await updateDeploymentStatus(deployment.deploymentId, "done");
		await updateApplicationStatus(applicationId, "done");

		await sendBuildSuccessNotifications({
			projectName: application.environment.project.name,
			applicationName: application.name,
			applicationType: "application",
			buildLink,
			organizationId: application.environment.project.organizationId,
			domains: application.domains,
			environmentName: application.environment.name,
		});
	} catch (error) {
		const errorMessage = await getBuildErrorMessage(
			error,
			deployment.logPath,
			serverId,
		);
		await writeDeploymentErrorLog(deployment, serverId, error);
		await updateDeploymentStatus(deployment.deploymentId, "error");
		await updateApplicationStatus(applicationId, "error");

		await sendBuildErrorNotifications({
			projectName: application.environment.project.name,
			applicationName: application.name,
			applicationType: "application",
			errorMessage,
			buildLink,
			organizationId: application.environment.project.organizationId,
		});

		throw error;
	} finally {
		// Only extract commit info for non-docker sources
		if (application.sourceType !== "docker") {
			const commitInfo = await getGitCommitInfo({
				appName: application.appName,
				type: "application",
				serverId: serverId,
			});
			if (commitInfo) {
				await updateDeployment(deployment.deploymentId, {
					title: commitInfo.message,
					description: `Commit: ${commitInfo.hash}`,
				});
			}
		}
	}
	return true;
};

export const rebuildApplication = async ({
	applicationId,
	titleLog = "Rebuild deployment",
	descriptionLog = "",
}: {
	applicationId: string;
	titleLog: string;
	descriptionLog: string;
}) => {
	if (IS_SERVERLESS) {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message:
				"Serverless rebuild must be enqueued via the Postgres deployment worker.",
		});
	}
	const application = await findApplicationById(applicationId);
	const serverId = application.buildServerId || application.serverId;
	const buildLink = `${await getTapehostUrl()}/dashboard/project/${application.environment.projectId}/environment/${application.environmentId}/services/application/${application.applicationId}?tab=deployments`;

	const deployment = await createDeployment({
		applicationId: applicationId,
		title: titleLog,
		description: descriptionLog,
	});

	try {
		let command = "set -e;";
		// Check case for docker only
		command += await getBuildCommand(application);
		const commandWithLog = `(${command}) >> ${deployment.logPath} 2>&1`;
		if (serverId) {
			await execAsyncRemote(serverId, commandWithLog);
		} else {
			await execAsync(commandWithLog);
		}
		await mechanizeDockerContainer(application);
		await updateDeploymentStatus(deployment.deploymentId, "done");
		await updateApplicationStatus(applicationId, "done");

		await sendBuildSuccessNotifications({
			projectName: application.environment.project.name,
			applicationName: application.name,
			applicationType: "application",
			buildLink,
			organizationId: application.environment.project.organizationId,
			domains: application.domains,
			environmentName: application.environment.name,
		});
	} catch (error) {
		await writeDeploymentErrorLog(deployment, serverId, error);
		await updateDeploymentStatus(deployment.deploymentId, "error");
		await updateApplicationStatus(applicationId, "error");
		throw error;
	}

	return true;
};

export const deployPreviewApplication = async ({
	applicationId,
	titleLog = "Preview Deployment",
	descriptionLog = "",
	previewDeploymentId,
}: {
	applicationId: string;
	titleLog: string;
	descriptionLog: string;
	previewDeploymentId: string;
}) => {
	const application = await findApplicationById(applicationId);

	const deployment = await createDeploymentPreview({
		title: titleLog,
		description: descriptionLog,
		previewDeploymentId: previewDeploymentId,
	});

	const previewDeployment =
		await findPreviewDeploymentById(previewDeploymentId);

	await updatePreviewDeployment(previewDeploymentId, {
		createdAt: new Date().toISOString(),
	});

	const previewDomain = getDomainHost(previewDeployment?.domain as Domain);
	const issueParams = {
		owner: application?.owner || "",
		repository: application?.repository || "",
		issue_number: previewDeployment.pullRequestNumber,
		comment_id: Number.parseInt(previewDeployment.pullRequestCommentId),
		githubId: application?.githubId || "",
	};
	try {
		const commentExists = await issueCommentExists({
			...issueParams,
		});
		if (!commentExists) {
			const result = await createPreviewDeploymentComment({
				...issueParams,
				previewDomain,
				appName: previewDeployment.appName,
				githubId: application?.githubId || "",
				previewDeploymentId,
			});

			if (!result) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Pull request comment not found",
				});
			}

			issueParams.comment_id = Number.parseInt(result?.pullRequestCommentId);
		}
		const buildingComment = getIssueComment(
			application.name,
			"running",
			previewDomain,
		);
		await updateIssueComment({
			...issueParams,
			body: `### Tapehost Preview Deployment\n\n${buildingComment}`,
		});
		application.appName = previewDeployment.appName;
		application.env = `${application.previewEnv}\nTAPEHOST_DEPLOY_URL=${previewDeployment?.domain?.host}`;
		application.buildArgs = `${application.previewBuildArgs}\nTAPEHOST_DEPLOY_URL=${previewDeployment?.domain?.host}`;
		application.buildSecrets = `${application.previewBuildSecrets}\nTAPEHOST_DEPLOY_URL=${previewDeployment?.domain?.host}`;
		application.rollbackActive = false;
		application.rollbackRegistry = null;

		const serverId = application.buildServerId || application.serverId;
		let command = "set -e;";
		if (application.sourceType === "github") {
			command += await cloneGithubRepository({
				...application,
				serverId,
				appName: previewDeployment.appName,
				branch: previewDeployment.branch,
			});
			command += await getBuildCommand(application);

			const commandWithLog = `(${command}) >> ${deployment.logPath} 2>&1`;
			if (serverId) {
				await execAsyncRemote(serverId, commandWithLog);
			} else {
				await execAsync(commandWithLog);
			}
			await mechanizeDockerContainer(application);
		}
		const successComment = getIssueComment(
			application.name,
			"success",
			previewDomain,
		);
		await updateIssueComment({
			...issueParams,
			body: `### Tapehost Preview Deployment\n\n${successComment}`,
		});
		await updateDeploymentStatus(deployment.deploymentId, "done");
		await updatePreviewDeployment(previewDeploymentId, {
			previewStatus: "done",
		});
	} catch (error) {
		const comment = getIssueComment(application.name, "error", previewDomain);
		await updateIssueComment({
			...issueParams,
			body: `### Tapehost Preview Deployment\n\n${comment}`,
		});
		await updateDeploymentStatus(deployment.deploymentId, "error");
		await updatePreviewDeployment(previewDeploymentId, {
			previewStatus: "error",
		});
		throw error;
	}

	return true;
};

export const rebuildPreviewApplication = async ({
	applicationId,
	titleLog = "Rebuild Preview Deployment",
	descriptionLog = "",
	previewDeploymentId,
}: {
	applicationId: string;
	titleLog: string;
	descriptionLog: string;
	previewDeploymentId: string;
}) => {
	const application = await findApplicationById(applicationId);
	const previewDeployment =
		await findPreviewDeploymentById(previewDeploymentId);

	const deployment = await createDeploymentPreview({
		title: titleLog,
		description: descriptionLog,
		previewDeploymentId: previewDeploymentId,
	});

	const previewDomain = getDomainHost(previewDeployment?.domain as Domain);
	const issueParams = {
		owner: application?.owner || "",
		repository: application?.repository || "",
		issue_number: previewDeployment.pullRequestNumber,
		comment_id: Number.parseInt(previewDeployment.pullRequestCommentId),
		githubId: application?.githubId || "",
	};

	try {
		const commentExists = await issueCommentExists({
			...issueParams,
		});
		if (!commentExists) {
			const result = await createPreviewDeploymentComment({
				...issueParams,
				previewDomain,
				appName: previewDeployment.appName,
				githubId: application?.githubId || "",
				previewDeploymentId,
			});

			if (!result) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Pull request comment not found",
				});
			}

			issueParams.comment_id = Number.parseInt(result?.pullRequestCommentId);
		}

		const buildingComment = getIssueComment(
			application.name,
			"running",
			previewDomain,
		);
		await updateIssueComment({
			...issueParams,
			body: `### Tapehost Preview Deployment\n\n${buildingComment}`,
		});

		// Set application properties for preview deployment
		application.appName = previewDeployment.appName;
		application.env = `${application.previewEnv}\nTAPEHOST_DEPLOY_URL=${previewDeployment?.domain?.host}`;
		application.buildArgs = `${application.previewBuildArgs}\nTAPEHOST_DEPLOY_URL=${previewDeployment?.domain?.host}`;
		application.buildSecrets = `${application.previewBuildSecrets}\nTAPEHOST_DEPLOY_URL=${previewDeployment?.domain?.host}`;
		application.rollbackActive = false;
		application.rollbackRegistry = null;

		const serverId = application.buildServerId || application.serverId;
		let command = "set -e;";
		// Only rebuild, don't clone repository
		command += await getBuildCommand(application);
		const commandWithLog = `(${command}) >> ${deployment.logPath} 2>&1`;
		if (serverId) {
			await execAsyncRemote(serverId, commandWithLog);
		} else {
			await execAsync(commandWithLog);
		}
		await mechanizeDockerContainer(application);

		const successComment = getIssueComment(
			application.name,
			"success",
			previewDomain,
		);
		await updateIssueComment({
			...issueParams,
			body: `### Tapehost Preview Deployment\n\n${successComment}`,
		});
		await updateDeploymentStatus(deployment.deploymentId, "done");
		await updatePreviewDeployment(previewDeploymentId, {
			previewStatus: "done",
		});
	} catch (error) {
		const serverId = application.buildServerId || application.serverId;
		await writeDeploymentErrorLog(deployment, serverId, error);

		const comment = getIssueComment(application.name, "error", previewDomain);
		await updateIssueComment({
			...issueParams,
			body: `### Tapehost Preview Deployment\n\n${comment}`,
		});
		await updateDeploymentStatus(deployment.deploymentId, "error");
		await updatePreviewDeployment(previewDeploymentId, {
			previewStatus: "error",
		});
		throw error;
	}

	return true;
};

export const getApplicationStats = async (appName: string) => {
	if (appName === "tapehost") {
		return await getAdvancedStats(appName);
	}
	const filter = {
		status: ["running"],
		label: [`com.docker.swarm.service.name=${appName}`],
	};

	const containers = await docker.listContainers({
		filters: JSON.stringify(filter),
	});

	const container = containers[0];
	if (!container || container?.State !== "running") {
		return null;
	}

	const data = await getAdvancedStats(appName);

	return data;
};
