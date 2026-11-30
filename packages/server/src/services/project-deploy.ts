import { IS_SERVERLESS } from "@tapehost/server/runtime/serverless";
import { TRPCError } from "@trpc/server";
import {
	assertUserCanAccessProject,
	findProjectById,
	findProjectDeployUnit,
	updateProjectStatus,
} from "./project";

export type DeployProjectInput = {
	projectId: string;
	title?: string;
	description?: string;
	networkProfile?: "operator-testnet-1952" | "operator-mainnet-fork";
};

export const prepareProjectDeploy = async (
	input: DeployProjectInput,
	ctx: {
		user: { id: string };
		session: { activeOrganizationId?: string | null };
	},
) => {
	if (!IS_SERVERLESS) {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "Project deploy is only supported in serverless mode",
		});
	}
	const project = await findProjectById(input.projectId);
	assertUserCanAccessProject(
		project,
		ctx.user.id,
		ctx.session.activeOrganizationId,
	);
	const unit = await findProjectDeployUnit(input.projectId);
	if (unit.buildType !== "static") {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "Only static projects can be deployed in serverless mode",
		});
	}
	await updateProjectStatus(input.projectId, "running");
	return {
		project,
		unit,
		titleLog: input.title ?? "Manual deployment",
		descriptionLog: input.description ?? "",
		networkProfile: input.networkProfile,
	};
};