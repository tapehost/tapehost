import { eq } from "drizzle-orm";
import { db } from "../../db";
import { applications } from "../../db/schema/application";
import { OperatorWalletCustomerService } from "../operator-wallet/customer-service";
import { runDeploymentGasPreflight } from "./deployment-gas-preflight";

export type DeploymentGasPreflightAck = {
	estimateDigest: string;
	proceedDespiteLowBalance: boolean;
};

export async function validateDeploymentGasEnqueue(input: {
	applicationId: string;
	customerUserId: string;
	gasPreflightAck?: DeploymentGasPreflightAck;
	networkProfile?: string | null;
}): Promise<void> {
	const app = await db.query.applications.findFirst({
		where: eq(applications.applicationId, input.applicationId),
		columns: { buildType: true },
	});
	if (!app || app.buildType !== "static") {
		return;
	}

	const customerService = new OperatorWalletCustomerService();
	const preflight = await runDeploymentGasPreflight({
		applicationId: input.applicationId,
		deploymentId: `enqueue-${input.applicationId}`,
		customerUserId: input.customerUserId,
		customerService,
		networkProfile: input.networkProfile,
	});

	if (preflight.estimate.status === "unavailable") {
		throw new Error(
			"deployment gas estimate is unavailable; refresh and try again before deploying",
		);
	}

	if (!preflight.warnRecommended) {
		return;
	}

	if (!input.gasPreflightAck?.proceedDespiteLowBalance) {
		throw new Error(
			"operator OKB balance is below the recommended amount for this deployment; review the funding warning in the dashboard",
		);
	}

	if (
		input.gasPreflightAck.estimateDigest !== preflight.estimate.estimateDigest
	) {
		throw new Error(
			"gas estimate changed since you confirmed; review the funding warning again",
		);
	}
}