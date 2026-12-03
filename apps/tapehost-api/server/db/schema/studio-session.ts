import { relations } from "drizzle-orm";
import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { organization } from "./account";
import { projects } from "./project";
import { user } from "./user";

export const studioSession = pgTable("studio_session", {
	projectId: text("project_id")
		.primaryKey()
		.references(() => projects.projectId, { onDelete: "cascade" }),
	organizationId: text("organization_id")
		.notNull()
		.references(() => organization.id, { onDelete: "cascade" }),
	createdByUserId: text("created_by_user_id")
		.notNull()
		.references(() => user.id, { onDelete: "cascade" }),
	/** Source of truth for the project's files; the sandbox is only a cache of these. */
	files: jsonb("files")
		.$type<Record<string, string>>()
		.notNull()
		.default({}),
	createdAt: timestamp("created_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.notNull()
		.defaultNow(),
});

export const studioSessionRelations = relations(studioSession, ({ one }) => ({
	project: one(projects, {
		fields: [studioSession.projectId],
		references: [projects.projectId],
	}),
	organization: one(organization, {
		fields: [studioSession.organizationId],
		references: [organization.id],
	}),
	createdBy: one(user, {
		fields: [studioSession.createdByUserId],
		references: [user.id],
	}),
}));