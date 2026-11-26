import { randomUUID } from "node:crypto";
import { db } from "../../db";
import { deploymentPublishGasRecords } from "../../db/schema/deployment-publish-gas";
import type { DeploymentGasEstimate } from "./deployment-gas-estimate";
import type { DeploymentGasPlan } from "./deployment-gas-plan";
import type { DeploymentGasPreflightResult } from "./deployment-gas-preflight";

function planJsonForDb(plan: DeploymentGasPlan) {
	return {
		containerPolicy: plan.containerPolicy,
		transactionCount: plan.transactionCount,
		fileCount: plan.fileCount,
		artifactSource: plan.artifactSource,
		totalGasUnits: plan.totalGasUnits.toString(),
		lines: plan.lines.map((line) => ({
			operation: line.operation,
			transactionCount: line.transactionCount,
			gasUnitsPerTx: line.gasUnitsPerTx.toString(),
		})),
	};
}

export async function recordDeploymentGasPreflight(input: {
	applicationId: string;
	deploymentId?: string;
	customerUserId: string;
	preflight: DeploymentGasPreflightResult;
	acknowledgedRisk?: boolean;
}): Promise<string> {
	const id = randomUUID();
	await db.insert(deploymentPublishGasRecords).values({
		id,
		applicationId: input.applicationId,
		deploymentId: input.deploymentId ?? null,
		customerUserId: input.customerUserId,
		phase: "preflight",
		estimateDigest: input.preflight.estimate.estimateDigest,
		planJson: planJsonForDb(input.preflight.estimate.plan),
		estimatedMinWei: input.preflight.estimate.estimatedMinCostWei,
		recommendedWei: input.preflight.estimate.recommendedBalanceWei,
		balanceBeforeWei: input.preflight.balance?.balanceWei ?? null,
		acknowledgedRisk: input.acknowledgedRisk ? "1" : null,
	});
	return id;
}

export async function recordDeploymentGasOutcome(input: {
	applicationId: string;
	deploymentId: string;
	customerUserId: string;
	phase: "pre_submit" | "completed" | "failed_partial";
	estimate?: DeploymentGasEstimate;
	balanceBeforeWei?: string | null;
	actualGasWei?: string | null;
	remainingBalanceWei?: string | null;
	txHashes?: string[];
	failureReason?: string;
}): Promise<void> {
	await db.insert(deploymentPublishGasRecords).values({
		id: randomUUID(),
		applicationId: input.applicationId,
		deploymentId: input.deploymentId,
		customerUserId: input.customerUserId,
		phase: input.phase,
		estimateDigest: input.estimate?.estimateDigest ?? null,
		planJson: input.estimate?.plan
			? planJsonForDb(input.estimate.plan)
			: null,
		estimatedMinWei: input.estimate?.estimatedMinCostWei ?? null,
		recommendedWei: input.estimate?.recommendedBalanceWei ?? null,
		balanceBeforeWei: input.balanceBeforeWei ?? null,
		actualGasWei: input.actualGasWei ?? null,
		remainingBalanceWei: input.remainingBalanceWei ?? null,
		txHashes: input.txHashes ?? null,
		failureReason: input.failureReason ?? null,
	});
}