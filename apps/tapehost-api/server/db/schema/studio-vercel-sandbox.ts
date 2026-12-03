import { relations } from "drizzle-orm";
import { pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { organization } from "./account";
import { projects } from "./project";
import { user } from "./user";

export const studioVercelSandbox = pgTable(
	"studio_vercel_sandbox",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => nanoid()),
		projectId: text("project_id").references(() => projects.projectId, {
			onDelete: "cascade",
		}),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organization.id, { onDelete: "cascade" }),
		vercelSandboxId: text("vercel_sandbox_id").notNull(),
		previewUrl: text("preview_url").notNull(),
		provider: text("provider").notNull().default("vercel"),
		status: text("status").notNull().default("running"),
		lastActivityAt: timestamp("last_activity_at", { withTimezone: true }),
		createdAt: timestamp("created_at", { withTimezone: true })
			.notNull()
			.defaultNow(),
	},
	(table) => [
		uniqueIndex("studio_vercel_sandbox_project_idx").on(table.projectId),
	],
);

export const studioVercelSandboxRelations = relations(
	studioVercelSandbox,
	({ one }) => ({
		project: one(projects, {
			fields: [studioVercelSandbox.projectId],
			references: [projects.projectId],
		}),
		user: one(user, {
			fields: [studioVercelSandbox.userId],
			references: [user.id],
		}),
		organization: one(organization, {
			fields: [studioVercelSandbox.organizationId],
			references: [organization.id],
		}),
	}),
);