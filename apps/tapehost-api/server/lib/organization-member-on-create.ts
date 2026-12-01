import { and, eq } from "drizzle-orm";
import { db } from "../db";
import * as schema from "../db/schema";
import { projects } from "../db/schema";
import { IS_SERVERLESS } from "../runtime/serverless";

type CreatedMember = {
	id: string;
	userId: string;
	organizationId: string;
	role: string;
};

/** Side effects when a row is inserted into `member` (not owner notifications). */
export async function onOrganizationMemberCreated(createdMember: CreatedMember) {
	const org = await db.query.organization.findFirst({
		where: eq(schema.organization.id, createdMember.organizationId),
	});
	if (!org) return;
	if (createdMember.userId === org.ownerId) return;

	if (!IS_SERVERLESS) return;

	const orgProjects = await db
		.select({ projectId: projects.projectId })
		.from(projects)
		.where(eq(projects.organizationId, org.id));
	if (orgProjects.length === 0) return;

	await db
		.update(schema.member)
		.set({
			accessedProjects: orgProjects.map((p) => p.projectId),
		})
		.where(
			and(
				eq(schema.member.id, createdMember.id),
				eq(schema.member.organizationId, org.id),
			),
		);
}