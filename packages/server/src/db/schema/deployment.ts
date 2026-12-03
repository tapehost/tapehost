import { relations } from "drizzle-orm";
import {
	type AnyPgColumn,
	boolean,
	jsonb,
	pgEnum,
	pgTable,
	text,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { nanoid } from "nanoid";
import { z } from "zod";
import { applications } from "./application";
import { backups } from "./backups";
import { compose } from "./compose";
import { projects } from "./project";
import { previewDeployments } from "./preview-deployments";
import { rollbacks } from "./rollbacks";
import { schedules } from "./schedule";
import { server } from "./server";
import { volumeBackups } from "./volume-backups";
export const deploymentStatus = pgEnum("deploymentStatus", [
	"queued",
	"running",
	"done",
	"error",
	"cancelled",
]);

export type DewebTapeBindingStatus =
	| "skipped"
	| "bound"
	| "already_live"
	| "binding_failed";

/** Persisted DomainBinding outcome for a deployment (schema v2). */
export type DewebTapeBindingSnapshot = {
	bindingStatus: DewebTapeBindingStatus;
	tapeName?: string;
	domainBindingAddress?: string;
	bindingTransactionHash?: string;
	paidUntil?: string;
	bindingVerifiedAt?: string;
	bindingError?: string;
	cpuIndex?: number;
	bindMonths?: number;
	bindValueWei?: string;
	attemptedAt?: string;
	/** @deprecated Stage 17–18 legacy field; normalized on read */
	status?: DewebTapeBindingStatus;
	/** @deprecated use domainBindingAddress */
	domainBinding?: string;
	/** @deprecated use bindingTransactionHash */
	bindTxHash?: string;
	/** @deprecated use paidUntil ISO */
	paidUntilUnix?: number;
	/** @deprecated use bindingError */
	error?: string;
};

export type DewebPublishSnapshot = {
	/** Publish-time network profile (e.g. operator-testnet-1952). */
	profile: string;
	/** Explicit network id; matches `profile` on new records (schema v2). */
	networkProfile?: string;
	chainId: number;
	container: string;
	tokenId: string;
	processor: string;
	siteRegistry: string;
	factory?: string;
	opener?: string;
	transactionHashes?: string[];
	publishedAt?: string;
	tapeBinding?: DewebTapeBindingSnapshot;
	/** Files verified on-chain; container access available. */
	websitePublished?: boolean;
	/** Canonical Tape name resolves in the viewer (not container hash). */
	tapeUrlReady?: boolean;
	schemaVersion?: number;
};

export const deployments = pgTable("deployment", {
	deploymentId: text("deploymentId")
		.notNull()
		.primaryKey()
		.$defaultFn(() => nanoid()),
	title: text("title").notNull(),
	description: text("description"),
	status: deploymentStatus("status").default("running"),
	logPath: text("logPath").notNull(),
	pid: text("pid"),
	projectId: text("projectId")
		.notNull()
		.references(() => projects.projectId, {
			onDelete: "cascade",
		}),
	applicationId: text("applicationId").references(
		() => applications.applicationId,
		{ onDelete: "cascade" },
	),
	composeId: text("composeId").references(() => compose.composeId, {
		onDelete: "cascade",
	}),
	serverId: text("serverId").references(() => server.serverId, {
		onDelete: "cascade",
	}),
	isPreviewDeployment: boolean("isPreviewDeployment").default(false),
	previewDeploymentId: text("previewDeploymentId").references(
		(): AnyPgColumn => previewDeployments.previewDeploymentId,
		{ onDelete: "cascade" },
	),
	createdAt: text("createdAt")
		.notNull()
		.$defaultFn(() => new Date().toISOString()),
	startedAt: text("startedAt"),
	finishedAt: text("finishedAt"),
	errorMessage: text("errorMessage"),
	scheduleId: text("scheduleId").references(
		(): AnyPgColumn => schedules.scheduleId,
		{ onDelete: "cascade" },
	),
	backupId: text("backupId").references((): AnyPgColumn => backups.backupId, {
		onDelete: "cascade",
	}),
	rollbackId: text("rollbackId").references(
		(): AnyPgColumn => rollbacks.rollbackId,
		{ onDelete: "cascade" },
	),
	volumeBackupId: text("volumeBackupId").references(
		(): AnyPgColumn => volumeBackups.volumeBackupId,
		{ onDelete: "cascade" },
	),
	buildServerId: text("buildServerId").references(() => server.serverId, {
		onDelete: "cascade",
	}),
	dewebPublish: jsonb("dewebPublish").$type<DewebPublishSnapshot | null>(),
	targetNetworkProfile: text("targetNetworkProfile"),
	sourceCommitSha: text("sourceCommitSha"),
	sourceCommitMessage: text("sourceCommitMessage"),
	source: text("source"),
});

export const deploymentsRelations = relations(deployments, ({ one }) => ({
	project: one(projects, {
		fields: [deployments.projectId],
		references: [projects.projectId],
	}),
	application: one(applications, {
		fields: [deployments.applicationId],
		references: [applications.applicationId],
	}),
	compose: one(compose, {
		fields: [deployments.composeId],
		references: [compose.composeId],
	}),
	server: one(server, {
		fields: [deployments.serverId],
		references: [server.serverId],
		relationName: "deploymentServer",
	}),
	buildServer: one(server, {
		fields: [deployments.buildServerId],
		references: [server.serverId],
		relationName: "deploymentBuildServer",
	}),
	previewDeployment: one(previewDeployments, {
		fields: [deployments.previewDeploymentId],
		references: [previewDeployments.previewDeploymentId],
	}),
	schedule: one(schedules, {
		fields: [deployments.scheduleId],
		references: [schedules.scheduleId],
	}),
	backup: one(backups, {
		fields: [deployments.backupId],
		references: [backups.backupId],
	}),
	rollback: one(rollbacks, {
		fields: [deployments.rollbackId],
		references: [rollbacks.rollbackId],
	}),
	volumeBackup: one(volumeBackups, {
		fields: [deployments.volumeBackupId],
		references: [volumeBackups.volumeBackupId],
	}),
}));

const schema = createInsertSchema(deployments, {
	title: z.string().min(1),
	status: z.string().default("running"),
	logPath: z.string().min(1),
	applicationId: z.string(),
	composeId: z.string(),
	description: z.string().optional(),
	previewDeploymentId: z.string(),
	buildServerId: z.string(),
});
export const apiCreateDeployment = schema
	.pick({
		title: true,
		status: true,
		logPath: true,
		applicationId: true,
		description: true,
		previewDeploymentId: true,
	})
	.extend({
		applicationId: z.string().min(1),
	});

export const apiCreateDeploymentPreview = schema
	.pick({
		title: true,
		status: true,
		logPath: true,
		description: true,
		previewDeploymentId: true,
	})
	.extend({
		previewDeploymentId: z.string().min(1),
	});

export const apiCreateDeploymentCompose = schema
	.pick({
		title: true,
		status: true,
		logPath: true,
		composeId: true,
		description: true,
	})
	.extend({
		composeId: z.string().min(1),
	});

export const apiCreateDeploymentBackup = schema
	.pick({
		title: true,
		status: true,
		logPath: true,
		backupId: true,
		description: true,
	})
	.extend({
		backupId: z.string().min(1),
	});

export const apiCreateDeploymentServer = schema
	.pick({
		title: true,
		status: true,
		logPath: true,
		serverId: true,
		description: true,
	})
	.extend({
		serverId: z.string().min(1),
	});

export const apiCreateDeploymentSchedule = schema
	.pick({
		title: true,
		status: true,
		logPath: true,
		description: true,
	})
	.extend({
		scheduleId: z.string().min(1),
	});

export const apiCreateDeploymentVolumeBackup = schema
	.pick({
		title: true,
		status: true,
		logPath: true,
		description: true,
	})
	.extend({
		volumeBackupId: z.string().min(1),
	});

export const apiFindAllByApplication = z.object({
	applicationId: z.string().min(1),
});

export const apiFindAllByCompose = z.object({
	composeId: z.string().min(1),
});

export const apiFindAllByServer = z.object({
	serverId: z.string().min(1),
});

export const apiFindAllByType = z.object({
	id: z.string().min(1),
	type: z.enum([
		"application",
		"compose",
		"server",
		"schedule",
		"previewDeployment",
		"backup",
		"volumeBackup",
		"project",
	]),
});
