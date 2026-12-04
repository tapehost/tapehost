import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db } from "../../db";
import { deployments } from "../../db/schema/deployment";
import { resolveAuthenticatedOperatorBalanceSnapshot } from "../operator-wallet/balance-snapshot";
import type { OperatorWalletCustomerService } from "../operator-wallet/customer-service";
import { resolveOperatorPublishPlan } from "./resolve-publish-plan";
import {
	buildDeploymentGasPlan,
	type DeploymentGasArtifactFile,
} from "./deployment-gas-plan";
import { estimateDeploymentGasCost } from "./deployment-gas-estimate";
import { loadArtifactFilesFromDeploymentManifest } from "./load-build-manifest";
import { resolveProtocolFeeWeiForProfile } from "./resolve-protocol-fee-wei";
import { resolveNewContainerNativeFeesWei } from "./resolve-publish-native-fees";

export type DeploymentGasPreflightResult = {
	estimate: Awaited<ReturnType<typeof estimateDeploymentGasCost>>;
	balance: Awaited<ReturnType<typeof resolveAuthenticatedOperatorBalanceSnapshot>>;
	/** Shortfall vs recommended balance when warnRecommended */
	shortfallWei: string | null;
	/** Shortfall vs estimated minimum when balance is below minimum */
	shortfallMinWei: string | null;
	warnRecommended: boolean;
	warnBelowMinimum: boolean;
};

function compareWei(a: string, b: string): number {
	const aa = BigInt(a);
	const bb = BigInt(b);
	if (aa < bb) return -1;
	if (aa > bb) return 1;
	return 0;
}

async function resolveArtifactFiles(
	deployUnit: { applicationId?: string; projectId?: string },
	explicit?: DeploymentGasArtifactFile[],
): Promise<{
	files: DeploymentGasArtifactFile[];
	source: "manifest" | "provided" | "inferred";
}> {
	if (explicit?.length) {
		return { files: explicit, source: "provided" };
	}

	const unitFilter = deployUnit.projectId
		? eq(deployments.projectId, deployUnit.projectId)
		: eq(deployments.applicationId, deployUnit.applicationId!);

	const last = await db.query.deployments.findFirst({
		where: and(unitFilter, eq(deployments.status, "done")),
		orderBy: desc(deployments.finishedAt),
	});

	if (last?.deploymentId) {
		const fromManifest = await loadArtifactFilesFromDeploymentManifest(
			last.deploymentId,
		);
		if (fromManifest?.length) {
			return { files: fromManifest, source: "manifest" };
		}
	}

	return {
		files: [{ path: "index.html", sizeBytes: 8_192 }],
		source: "inferred",
	};
}

export async function runDeploymentGasPreflight(input: {
	applicationId: string;
	projectId?: string;
	deploymentId: string;
	customerUserId: string;
	customerService: OperatorWalletCustomerService;
	files?: DeploymentGasArtifactFile[];
	networkProfile?: string | null;
}): Promise<DeploymentGasPreflightResult> {
	const publishPlan = await resolveOperatorPublishPlan({
		applicationId: input.projectId ? undefined : input.applicationId,
		projectId: input.projectId,
		deploymentId: input.deploymentId,
		queueId: input.deploymentId,
		networkProfile: input.networkProfile,
	});

	const artifact = await resolveArtifactFiles(
		{
			applicationId: input.projectId ? undefined : input.applicationId,
			projectId: input.projectId,
		},
		input.files,
	);
	const protocolFeeWei = await resolveProtocolFeeWeiForProfile(
		publishPlan.profile,
		publishPlan.chainId,
	);
	const plan = buildDeploymentGasPlan({
		containerPolicy: publishPlan.containerPolicy,
		tapeBindOnly: publishPlan.tapeBindOnly === true,
		files: publishPlan.tapeBindOnly ? [] : artifact.files,
		includeSetFallback:
			!publishPlan.tapeBindOnly && artifact.files.length > 0,
		includeDomainBinding: true,
		artifactSource: artifact.source,
		networkProfile: publishPlan.profile,
		protocolFeeWei,
	});

	let nativeProvisionFeeWei = 0n;
	let nativeFeeBreakdown: Awaited<
		ReturnType<typeof estimateDeploymentGasCost>
	>["nativeFeeBreakdown"] = null;
	if (publishPlan.containerPolicy === "new-per-deployment" && !publishPlan.tapeBindOnly) {
		const native = await resolveNewContainerNativeFeesWei({
			profile: publishPlan.profile,
			chainId: publishPlan.chainId,
		});
		if (native) {
			nativeProvisionFeeWei = native.totalProvisionWei;
			nativeFeeBreakdown = {
				transistorMintWei: native.transistorMintWei.toString(),
				tapeoutFeeWei: native.tapeoutFeeWei.toString(),
				openFeeWei: native.openFeeWei.toString(),
			};
		}
	}

	const estimate = await estimateDeploymentGasCost(
		plan,
		publishPlan.chainId,
		publishPlan.profile,
		nativeProvisionFeeWei,
		nativeFeeBreakdown,
	);
	const balance = await resolveAuthenticatedOperatorBalanceSnapshot(
		input.customerUserId,
		input.customerService,
		{ networkProfile: publishPlan.profile },
	);

	let shortfallWei: string | null = null;
	let shortfallMinWei: string | null = null;
	let warnRecommended = false;
	let warnBelowMinimum = false;

	if (
		estimate.status === "ok" &&
		estimate.recommendedBalanceWei &&
		estimate.estimatedMinCostWei &&
		balance?.status === "ok" &&
		balance.balanceWei
	) {
		const cmpRec = compareWei(
			balance.balanceWei,
			estimate.recommendedBalanceWei,
		);
		const cmpMin = compareWei(
			balance.balanceWei,
			estimate.estimatedMinCostWei,
		);
		warnRecommended = cmpRec <= 0;
		warnBelowMinimum = cmpMin < 0;
		if (warnRecommended) {
			shortfallWei = (
				BigInt(estimate.recommendedBalanceWei) - BigInt(balance.balanceWei)
			).toString();
		}
		if (warnBelowMinimum) {
			shortfallMinWei = (
				BigInt(estimate.estimatedMinCostWei) - BigInt(balance.balanceWei)
			).toString();
		}
	}

	return {
		estimate,
		balance,
		shortfallWei,
		shortfallMinWei,
		warnRecommended,
		warnBelowMinimum,
	};
}