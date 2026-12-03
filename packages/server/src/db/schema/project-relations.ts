import { relations } from "drizzle-orm";
import { organization } from "./account";
import { deployments } from "./deployment";
import { github } from "./github";
import { projectTags } from "./tag";
import { user } from "./user";
import { projects } from "./project";

export const projectRelations = relations(projects, ({ many, one }) => ({
	projectTags: many(projectTags),
	organization: one(organization, {
		fields: [projects.organizationId],
		references: [organization.id],
	}),
	owner: one(user, {
		fields: [projects.ownerUserId],
		references: [user.id],
	}),
	deployments: many(deployments),
	github: one(github, {
		fields: [projects.githubId],
		references: [github.githubId],
	}),
}));