import { TRPCError } from "@trpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@tapehost/server/db";
import { projects } from "@tapehost/server/db/schema";
import { IS_SERVERLESS } from "@tapehost/server/runtime/serverless";
import { createProject } from "./project";
import type { PermissionCtx } from "@tapehost/server/services/permission";

export async function ensureCliProject(
	ctx: PermissionCtx,
	input: {
		name: string;
		buildPath?: string;
	},
) {
	if (!IS_SERVERLESS) {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "CLI-first deploy requires serverless Tapehost",
		});
	}

	const projectName = input.name.trim();
	if (!projectName) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "Project name is required",
		});
	}

	const scope = {
		ownerUserId: ctx.user.id,
		organizationId: ctx.session.activeOrganizationId || null,
	};

	const orgFilter = scope.organizationId
		? eq(projects.organizationId, scope.organizationId)
		: isNull(projects.organizationId);

	const existing = await db.query.projects.findFirst({
		where: and(
			eq(projects.ownerUserId, scope.ownerUserId),
			eq(projects.name, projectName),
			orgFilter,
		),
		columns: { projectId: true, sourceType: true },
	});

	if (existing?.sourceType === "cli") {
		return {
			projectId: existing.projectId,
			created: false as const,
		};
	}

	if (existing) {
		throw new TRPCError({
			code: "CONFLICT",
			message:
				"A project with this name already exists. Link it in the dashboard or use a different directory name.",
		});
	}

	const created = await createProject(
		{
			name: projectName,
			description:
				"Static frontend: deploy from CLI, connect Git later in the dashboard.",
			sourceType: "cli",
			buildType: "static",
		},
		scope,
	);

	const buildPath = input.buildPath?.trim() || "/";
	if (buildPath !== "/") {
		const { updateProjectById } = await import("@tapehost/server/services/project");
		await updateProjectById(created.project.projectId, {
			buildPath,
		});
	}

	return {
		projectId: created.project.projectId,
		created: true as const,
	};
}