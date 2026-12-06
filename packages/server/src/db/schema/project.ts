import { VALID_BRANCH_REGEX } from "@tapehost/server/utils/git-branch-validation";
import { boolean, pgTable, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { nanoid } from "nanoid";
import { z } from "zod";
import { organization } from "./account";
import { github } from "./github";
import { buildType, sourceType } from "./shared";
import { applicationStatus } from "./shared";
import { user } from "./user";
import {
	APP_NAME_MESSAGE,
	APP_NAME_REGEX,
	encryptedText,
	generateAppName,
	isSafeBuildPath,
} from "./utils";

const buildPath = z.string().refine(isSafeBuildPath, "Invalid build path");

export const projects = pgTable("project", {
	projectId: text("projectId")
		.notNull()
		.primaryKey()
		.$defaultFn(() => nanoid()),
	name: text("name").notNull(),
	description: text("description"),
	createdAt: text("createdAt")
		.notNull()
		.$defaultFn(() => new Date().toISOString()),
	ownerUserId: text("ownerUserId")
		.notNull()
		.references(() => user.id, { onDelete: "cascade" }),
	organizationId: text("organizationId")
		.notNull()
		.references(() => organization.id, {
			onDelete: "cascade",
		}),
	env: encryptedText("env").notNull().default(""),
	appName: text("appName")
		.notNull()
		.$defaultFn(() => generateAppName("app")),
	refreshToken: text("refreshToken").$defaultFn(() => nanoid()),
	sourceType: sourceType("sourceType").notNull().default("github"),
	buildType: buildType("buildType").notNull().default("static"),
	buildPath: text("buildPath").default("/"),
	owner: text("owner"),
	repository: text("repository"),
	branch: text("branch"),
	githubId: text("githubId").references(() => github.githubId, {
		onDelete: "set null",
	}),
	autoDeploy: boolean("autoDeploy").notNull().default(true),
	autoDeployTestnet: boolean("autoDeployTestnet").notNull().default(true),
	autoDeployMainnet: boolean("autoDeployMainnet").notNull().default(false),
	enableSubmodules: boolean("enableSubmodules").notNull().default(false),
	deployStatus: applicationStatus("deployStatus").notNull().default("idle"),
});

const createSchema = createInsertSchema(projects, {
	projectId: z.string().min(1),
	name: z.string().min(1),
	description: z.string().optional(),
	env: z.string().optional(),
	appName: z
		.string()
		.min(1)
		.max(63)
		.regex(APP_NAME_REGEX, APP_NAME_MESSAGE)
		.optional(),
	buildPath,
	branch: z.string().regex(VALID_BRANCH_REGEX).optional(),
});

export const apiCreateProject = createSchema
	.pick({
		name: true,
		description: true,
		env: true,
	})
	.extend({
		tapeoutServiceKind: z.enum(["deweb_frontend", "tapeout_circuits"]).optional(),
		sourceType: z.enum(["github", "cli", "studio"]).optional(),
		buildType: z.enum(["static"]).optional(),
	});

export const apiFindOneProject = z.object({
	projectId: z.string().min(1),
});
export const apiRemoveProject = createSchema
	.pick({
		projectId: true,
	})
	.required();

export const apiUpdateProject = z.object({
	projectId: z.string().min(1),
	name: z.string().min(1).optional(),
	description: z.string().nullable().optional(),
	env: z.string().optional(),
	buildPath: buildPath.optional(),
	branch: z.string().regex(VALID_BRANCH_REGEX).optional(),
	owner: z.string().optional(),
	repository: z.string().optional(),
	autoDeploy: z.boolean().optional(),
	autoDeployTestnet: z.boolean().optional(),
	autoDeployMainnet: z.boolean().optional(),
});

export const apiSaveProjectGithub = z.object({
	projectId: z.string().min(1),
	githubId: z.string().min(1),
	owner: z.string().min(1),
	repository: z.string().min(1),
	branch: z.string().regex(VALID_BRANCH_REGEX),
	buildPath: buildPath.default("/"),
	watchPaths: z.array(z.string()).default([]),
	triggerType: z.enum(["push", "tag"]).default("push"),
	enableSubmodules: z.boolean().default(false),
});

export const apiDeployProject = z.object({
	projectId: z.string().min(1),
	title: z.string().optional(),
	description: z.string().optional(),
	networkProfile: z
		.enum(["operator-testnet-1952", "operator-mainnet-196"])
		.optional(),
	gasPreflightAck: z
		.object({
			estimateDigest: z.string(),
			proceedDespiteLowBalance: z.boolean(),
		})
		.optional(),
});

export const apiRedeployProject = apiDeployProject;