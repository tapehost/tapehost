import { and, eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { deploymentQueue } from "../../db/schema/deployment-queue";
import type * as schema from "../../db/schema";
import {
	OperatorWalletSigningError,
	OperatorWalletSigningUnauthorizedError,
} from "./signing-errors";

export type PublishingJobAuthorizationInput = {
	queueId: string;
	deploymentId: string;
	applicationId: string;
};

type ProjectDeploymentJob = {
	applicationType: "project";
	projectId: string;
};

export type AuthorizedPublishingJob = {
	queueId: string;
	deploymentId: string;
	applicationId: string;
};

export async function assertActivePublishingJobAuthorization(
	database: PostgresJsDatabase<typeof schema>,
	input: PublishingJobAuthorizationInput,
): Promise<AuthorizedPublishingJob> {
	const rows = await database
		.select()
		.from(deploymentQueue)
		.where(
			and(
				eq(deploymentQueue.queueId, input.queueId),
				eq(deploymentQueue.deploymentId, input.deploymentId),
			),
		)
		.limit(1);

	const row = rows[0];
	if (!row) {
		throw new OperatorWalletSigningUnauthorizedError("unknown publishing job");
	}
	if (row.status !== "claimed") {
		throw new OperatorWalletSigningUnauthorizedError("publishing job is not actively claimed");
	}

	const leaseExpiresAt = row.leaseExpiresAt ? Date.parse(row.leaseExpiresAt) : 0;
	if (!leaseExpiresAt || leaseExpiresAt <= Date.now()) {
		throw new OperatorWalletSigningUnauthorizedError("publishing job lease expired");
	}

	let job: ProjectDeploymentJob;
	try {
		job = JSON.parse(row.payload) as ProjectDeploymentJob;
	} catch {
		throw new OperatorWalletSigningError("invalid deployment job payload");
	}

	if (job.applicationType !== "project" || !job.projectId) {
		throw new OperatorWalletSigningUnauthorizedError(
			"only project deployment jobs are authorized for operator signing",
		);
	}

	if (job.projectId !== input.applicationId) {
		throw new OperatorWalletSigningUnauthorizedError(
			"applicationId does not match publishing job",
		);
	}

	return {
		queueId: input.queueId,
		deploymentId: input.deploymentId,
		applicationId: input.applicationId,
	};
}