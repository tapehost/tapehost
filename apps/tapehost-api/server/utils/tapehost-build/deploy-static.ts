import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { paths } from "@tapehost/server/constants";
import { IS_SERVERLESS } from "@tapehost/server/runtime/serverless";
import type { ProjectDeployUnit } from "@tapehost/server/types/deploy-unit";
import type { ApplicationNested } from "@tapehost/server/utils/builders";

type StaticBuildSource = ProjectDeployUnit & {
	publishDirectory?: string | null;
	projectIdForSpec: string;
};
import { cloneGithubRepository } from "@tapehost/server/utils/providers/github";
import { execAsyncStream } from "@tapehost/server/utils/process/execAsync";
import {
	stagedCliZipExists,
	stagedCliZipPath,
} from "../../services/cli-source-staging";
import { invokeTapehostBuild } from "./invoke";
import { invokeDewebPublish } from "./publish-deweb";
import type {
	DewebPublishResult,
	DewebPublishSpec,
	TapehostBuildJobSpec,
} from "./types";

const buildDataBase = () => {
	if (process.env.TAPEHOST_BUILD_DATA_DIR?.trim()) {
		return process.env.TAPEHOST_BUILD_DATA_DIR.trim();
	}
	return path.join(os.tmpdir(), "tapehost-build");
};

const dataRoots = () => {
	const base = buildDataBase();
	return {
		workspaceRoot: path.join(base, "workspaces"),
		// tapehost-build FSStore writes under {artifactRoot}/artifacts/{deploymentId}/bundle
		artifactRoot: base,
	};
};

const usesRemoteTapehostBuildWorker = () =>
	Boolean(process.env.TAPEHOST_BUILD_WORKER_URL?.trim());

const toStaticSource = (
	input: ProjectDeployUnit | ApplicationNested,
): StaticBuildSource => {
	if ("ownerUserId" in input) {
		return {
			...input,
			projectIdForSpec: input.projectId,
			publishDirectory: null,
		};
	}
	return {
		projectId: input.environment.projectId,
		name: input.name,
		appName: input.appName,
		sourceType: input.sourceType,
		buildType: input.buildType,
		buildPath: input.buildPath,
		owner: input.owner,
		repository: input.repository,
		branch: input.branch,
		githubId: input.githubId,
		enableSubmodules: input.enableSubmodules,
		ownerUserId:
			"ownerUserId" in input.environment.project
				? (input.environment.project.ownerUserId ?? "")
				: "",
		organizationId: input.environment.project.organizationId,
		projectIdForSpec: input.environment.projectId,
		publishDirectory: input.publishDirectory,
	};
};

export const prepareServerlessStaticSource = async (
	target: ProjectDeployUnit | ApplicationNested,
	deploymentId: string,
	log: (msg: string) => Promise<void>,
): Promise<string> => {
	const application = toStaticSource(target);
	if (application.sourceType === "cli" || application.sourceType === "studio") {
		const zipPath = stagedCliZipPath(deploymentId);
		if (!(await stagedCliZipExists(deploymentId))) {
			throw new Error("CLI source upload missing for this deployment");
		}
		await log(`Using CLI upload ${zipPath}`);
		return zipPath;
	}

	const outputPath = IS_SERVERLESS
		? path.join(
				os.tmpdir(),
				"tapehost-source",
				application.appName,
				"code",
			)
		: path.join(paths(false).APPLICATIONS_PATH, application.appName, "code");

	if (application.sourceType === "github") {
		const script = await cloneGithubRepository({
			appName: application.appName,
			owner: application.owner,
			branch: application.branch,
			githubId: application.githubId,
			repository: application.repository,
			enableSubmodules: application.enableSubmodules,
			serverId: null,
			outputPathOverride: outputPath,
		});
		await log("Cloning repository…");
		await execAsyncStream(script, (chunk) => {
			for (const line of chunk.split("\n")) {
				const trimmed = line.trim();
				if (trimmed) void log(trimmed);
			}
		});
		await log("Clone finished");
		return outputPath;
	}

	throw new Error(
		`Serverless static builds support GitHub, CLI, or Studio source (got ${application.sourceType}).`,
	);
};

export const buildServerlessStaticSpec = (
	target: ProjectDeployUnit | ApplicationNested,
	deploymentId: string,
	sourcePath: string,
	networkProfile?: string,
): TapehostBuildJobSpec => {
	const application = toStaticSource(target);
	const { workspaceRoot, artifactRoot } = dataRoots();
	const rootDir =
		application.buildPath && application.buildPath !== "/"
			? application.buildPath.replace(/^\//, "")
			: "";
	const isCliZip =
		application.sourceType === "cli" || application.sourceType === "studio";
	return {
		deploymentId,
		projectId: application.projectIdForSpec,
		...(isCliZip
			? { sourceZipPath: sourcePath }
			: { sourceDirPath: sourcePath }),
		rootDirectory: rootDir || undefined,
		outputDirectory: application.publishDirectory?.replace(/^\//, "") || undefined,
		networkProfile:
			networkProfile?.trim() ||
			process.env.TAPEHOST_BUILD_NETWORK_PROFILE?.trim() ||
			"operator-testnet-1952",
		workspaceRoot,
		artifactRoot,
	};
};

export const runServerlessStaticBuild = async (
	spec: TapehostBuildJobSpec,
	log: (msg: string) => Promise<void>,
) => {
	const remoteWorker = usesRemoteTapehostBuildWorker();
	// Remote build-service creates workspace/artifact dirs on the worker VM/container.
	const buildSpec: TapehostBuildJobSpec = remoteWorker
		? { ...spec, workspaceRoot: "", artifactRoot: "" }
		: spec;
	if (!remoteWorker) {
		await fs.mkdir(buildSpec.workspaceRoot, { recursive: true });
		await fs.mkdir(buildSpec.artifactRoot, { recursive: true });
	}
	const result = await invokeTapehostBuild(buildSpec, (line) => {
		void log(line);
	});
	await log(
		`Build ok — ${result.manifest.fileCount} files, sha256 ${result.manifest.artifactSha256}`,
	);
	return result;
};

export const publishStaticBundleToDeweb = async (
	bundleDir: string,
	deploymentId: string,
	log: (msg: string) => Promise<void>,
	context?: {
		applicationId?: string;
		projectId?: string;
		queueId?: string;
		customerUserId?: string;
		networkProfile?: string;
		gasPreflightAck?: {
			estimateDigest: string;
			proceedDespiteLowBalance: boolean;
		};
	},
): Promise<DewebPublishResult> => {
	if (process.env.TAPEHOST_PUBLISH_ENABLED === "0") {
		throw new Error(
			"DeWEB publish is required for static deploys (unset TAPEHOST_PUBLISH_ENABLED=0)",
		);
	}
	await log("Publishing bundle to DeWEB…");
	const deployUnitId = context?.projectId ?? context?.applicationId;
	if (deployUnitId && context.customerUserId) {
		const { assertDeploymentGasBeforePublish } = await import(
			"@tapehost/server/lib/operator-publishing/assert-deployment-gas-before-publish"
		);
		await assertDeploymentGasBeforePublish({
			applicationId: deployUnitId,
			projectId: context?.projectId,
			deploymentId,
			bundleDir,
			customerUserId: context.customerUserId,
			gasPreflightAck: context.gasPreflightAck,
			networkProfile: context.networkProfile,
		});
		await log("Deployment gas preflight verified before publish");
	}
	let operatorFields: Partial<DewebPublishSpec> = {};
	if (deployUnitId) {
		const { resolveOperatorPublishPlan } = await import(
			"../../lib/operator-publishing/resolve-publish-plan"
		);
		const plan = await resolveOperatorPublishPlan({
			applicationId: context?.projectId ? undefined : context?.applicationId,
			projectId: context?.projectId,
			deploymentId,
			queueId: context?.queueId ?? deploymentId,
			networkProfile: context.networkProfile,
		});
		operatorFields = plan;
	}
	const publishResult = await invokeDewebPublish(
		{ artifactDir: bundleDir, deploymentId, ...operatorFields },
		(line) => {
			void log(line);
		},
	);
	await log(`DeWEB container ${publishResult.container}`);
	for (const tx of publishResult.transactionHashes ?? []) {
		await log(`tx ${tx}`);
	}
	return publishResult;
};