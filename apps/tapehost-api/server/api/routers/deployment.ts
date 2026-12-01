import {
	assertHostScheduleAccess,
	execAsync,
	execAsyncRemote,
	findAllDeploymentsByApplicationId,
	findLatestDewebPublishForApplication,
	findAllDeploymentsByComposeId,
	findAllDeploymentsByServerId,
	findAllDeploymentsCentralized,
	findBackupById,
	findDeploymentById,
	findDeploymentOwnerById,
	findPreviewDeploymentById,
	findScheduleById,
	findVolumeBackupById,
	getAccessibleServerIds,
	IS_CLOUD,
	removeDeployment,
	resolveServicePath,
	updateDeploymentStatus,
} from "@tapehost/server";
import { db } from "@tapehost/server/db";
import { IS_SERVERLESS } from "@tapehost/server/runtime/serverless";
import {
	checkPermission,
	checkServicePermissionAndAccess,
	findMemberByUserId,
} from "@tapehost/server/services/permission";
import { findServerById } from "@tapehost/server/services/server";
import { assertUserCanAccessProject } from "@tapehost/server/services/project";
import { findAllDeploymentsByProjectId } from "../../../../../packages/server/src/services/deployment";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { audit } from "@/server/api/utils/audit";
import { assertDeploymentAccess } from "@/server/api/utils/deployment-access";
import {
	apiFindAllByApplication,
	apiFindAllByCompose,
	apiFindAllByServer,
	apiFindAllByType,
	deployments,
	projects,
	server,
} from "@/server/db/schema";
import { myQueue } from "@/server/queues/queueSetup";
import { fetchDeployApiJobs, type QueueJobRow } from "@/server/utils/deploy";
import { createTRPCRouter, protectedProcedure, withPermission } from "../trpc";

export const deploymentRouter = createTRPCRouter({
	allByProject: protectedProcedure
		.input(z.object({ projectId: z.string().min(1) }))
		.query(async ({ input, ctx }) => {
			const project = await db.query.projects.findFirst({
				where: eq(projects.projectId, input.projectId),
			});
			if (!project) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "Project not found",
				});
			}
			assertUserCanAccessProject(project, ctx.session.activeOrganizationId);
			const { normalizeDewebPublishSnapshot } = await import(
				"@tapehost/server/lib/deweb-publish/snapshot"
			);
			const list = await findAllDeploymentsByProjectId(input.projectId);
			return list.map((row) => ({
				...row,
				dewebPublish: normalizeDewebPublishSnapshot(row.dewebPublish),
			}));
		}),

	all: protectedProcedure
		.input(apiFindAllByApplication)
		.query(async ({ input, ctx }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				deployment: ["read"],
			});
			const { normalizeDewebPublishSnapshot } = await import(
				"@tapehost/server/lib/deweb-publish/snapshot"
			);
			const list = await findAllDeploymentsByApplicationId(input.applicationId);
			return list.map((row) => ({
				...row,
				dewebPublish: normalizeDewebPublishSnapshot(row.dewebPublish),
			}));
		}),

	latestDewebPublish: protectedProcedure
		.input(
			apiFindAllByApplication.extend({
				networkProfile: z
					.enum(["operator-testnet-1952", "operator-mainnet-fork"])
					.optional(),
			}),
		)
		.query(async ({ input, ctx }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				deployment: ["read"],
			});
			return await findLatestDewebPublishForApplication(
				input.applicationId,
				input.networkProfile,
			);
		}),

	listDeploymentNetworks: protectedProcedure.query(async () => {
		const { listDeploymentNetworks } = await import(
			"@tapehost/server/lib/deweb-publish/deployment-networks"
		);
		return listDeploymentNetworks();
	}),

	latestTapeAccess: protectedProcedure
		.input(apiFindAllByApplication)
		.query(async ({ input, ctx }) => {
			await checkServicePermissionAndAccess(ctx, input.applicationId, {
				deployment: ["read"],
			});
			const row = await db.query.deployments.findFirst({
				where: and(
					eq(deployments.applicationId, input.applicationId),
					eq(deployments.status, "done"),
					isNotNull(deployments.dewebPublish),
				),
				orderBy: desc(deployments.finishedAt),
			});
			if (!row) {
				return null;
			}
			const { buildDeploymentTapeAccess } = await import(
				"@tapehost/server/lib/deweb-publish/tape-access"
			);
			return buildDeploymentTapeAccess(row.deploymentId, row.dewebPublish);
		}),

	tapeAccess: protectedProcedure
		.input(z.object({ deploymentId: z.string().min(1) }))
		.query(async ({ input, ctx }) => {
			await assertDeploymentAccess(
				ctx,
				await findDeploymentOwnerById(input.deploymentId),
				"read",
			);
			const deployment = await findDeploymentById(input.deploymentId);
			const { buildDeploymentTapeAccess } = await import(
				"@tapehost/server/lib/deweb-publish/tape-access"
			);
			return buildDeploymentTapeAccess(
				deployment.deploymentId,
				deployment.dewebPublish,
			);
		}),

	allByCompose: protectedProcedure
		.input(apiFindAllByCompose)
		.query(async ({ input, ctx }) => {
			await checkServicePermissionAndAccess(ctx, input.composeId, {
				deployment: ["read"],
			});
			return await findAllDeploymentsByComposeId(input.composeId);
		}),
	allByServer: withPermission("deployment", "read")
		.input(apiFindAllByServer)
		.query(async ({ input, ctx }) => {
			const targetServer = await findServerById(input.serverId);
			if (targetServer.organizationId !== ctx.session.activeOrganizationId) {
				throw new TRPCError({
					code: "UNAUTHORIZED",
					message: "You don't have access to this server.",
				});
			}
			return await findAllDeploymentsByServerId(input.serverId);
		}),
	allCentralized: withPermission("deployment", "read").query(
		async ({ ctx }) => {
			const orgId = ctx.session.activeOrganizationId;
			const isPrivileged =
				ctx.user.role === "owner" || ctx.user.role === "admin";
			let accessedServices: string[] | null = null;
			let accessedProjects: string[] | null = null;
			if (IS_SERVERLESS) {
				// Org membership grants visibility to all org project deploys.
			} else if (!isPrivileged) {
				const member = await findMemberByUserId(ctx.user.id, orgId);
				accessedServices = member.accessedServices;
				accessedProjects = member.accessedProjects;
			}
			const { normalizeDewebPublishSnapshot } = await import(
				"@tapehost/server/lib/deweb-publish/snapshot"
			);
			const list = await findAllDeploymentsCentralized(orgId, {
				accessedServices,
				accessedProjects,
			});
			return list.map((row) => ({
				...row,
				dewebPublish: normalizeDewebPublishSnapshot(row.dewebPublish),
			}));
		},
	),

	queueList: withPermission("deployment", "read").query(async ({ ctx }) => {
		const orgId = ctx.session.activeOrganizationId;
		let rows: QueueJobRow[];

		if (IS_CLOUD) {
			const servers = await db.query.server.findMany({
				where: eq(server.organizationId, orgId),
				columns: { serverId: true },
			});
			const serverRowsArrays = await Promise.all(
				servers.map(({ serverId }) => fetchDeployApiJobs(serverId)),
			);
			rows = serverRowsArrays.flat();
			rows.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
		} else {
			const jobs = await myQueue.getJobs();
			const jobRows = await Promise.all(
				jobs.map(async (job) => {
					const state = await job.getState();
					return {
						id: String(job.id),
						name: job.name ?? undefined,
						data: job.data as Record<string, unknown>,
						timestamp: job.timestamp,
						processedOn: job.processedOn,
						finishedOn: job.finishedOn,
						failedReason: job.failedReason ?? undefined,
						state,
					};
				}),
			);
			jobRows.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
			rows = jobRows;
		}

		const accessedServices =
			ctx.user.role !== "owner" && ctx.user.role !== "admin"
				? (await findMemberByUserId(ctx.user.id, orgId)).accessedServices
				: null;
		const jobs = await Promise.all(
			rows.map(async (row) => ({
				...row,
				servicePath: await resolveServicePath(
					orgId,
					(row.data ?? {}) as Record<string, unknown>,
				),
			})),
		);
		return jobs.filter((job) => {
			const serviceId = String(
				job.data?.applicationId ?? job.data?.composeId ?? "",
			);
			return (
				job.servicePath.href &&
				(accessedServices === null || accessedServices.includes(serviceId))
			);
		});
	}),

	allByType: protectedProcedure
		.input(apiFindAllByType)
		.query(async ({ input, ctx }) => {
			if (input.type === "project") {
				const project = await db.query.projects.findFirst({
					where: eq(projects.projectId, input.id),
				});
				if (!project) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "Project not found",
					});
				}
				assertUserCanAccessProject(
					project,
					ctx.session.activeOrganizationId,
				);
				const { normalizeDewebPublishSnapshot } = await import(
					"@tapehost/server/lib/deweb-publish/snapshot"
				);
				const list = await findAllDeploymentsByProjectId(input.id);
				return list.map((row) => ({
					...row,
					dewebPublish: normalizeDewebPublishSnapshot(row.dewebPublish),
				}));
			}
			if (input.type === "schedule") {
				const schedule = await findScheduleById(input.id);
				await assertHostScheduleAccess(
					ctx,
					schedule.scheduleType,
					schedule.serverId,
				);
				const serviceId = schedule.applicationId || schedule.composeId;
				if (serviceId) {
					await checkServicePermissionAndAccess(ctx, serviceId, {
						deployment: ["read"],
					});
				} else if (schedule.serverId) {
					const targetServer = await findServerById(schedule.serverId);
					if (
						targetServer.organizationId !== ctx.session.activeOrganizationId
					) {
						throw new TRPCError({
							code: "UNAUTHORIZED",
							message: "You don't have access to this schedule.",
						});
					}
				}
			} else if (input.type === "server") {
				const accessibleServerIds = await getAccessibleServerIds(ctx.session);
				if (!accessibleServerIds.has(input.id)) {
					throw new TRPCError({
						code: "UNAUTHORIZED",
						message: "You don't have access to this server.",
					});
				}
				await checkPermission(ctx, { deployment: ["read"] });
			} else {
				let serviceId: string | null | undefined = input.id;
				if (input.type === "backup") {
					const backup = await findBackupById(input.id);
					serviceId =
						backup.postgresId ||
						backup.mysqlId ||
						backup.mariadbId ||
						backup.mongoId ||
						backup.libsqlId ||
						backup.composeId;
				} else if (input.type === "volumeBackup") {
					const volumeBackup = await findVolumeBackupById(input.id);
					serviceId =
						volumeBackup.applicationId ||
						volumeBackup.composeId ||
						volumeBackup.postgresId ||
						volumeBackup.mysqlId ||
						volumeBackup.mariadbId ||
						volumeBackup.mongoId ||
						volumeBackup.redisId ||
						volumeBackup.libsqlId;
				} else if (input.type === "previewDeployment") {
					const preview = await findPreviewDeploymentById(input.id);
					serviceId = preview.applicationId;
				}
				if (serviceId) {
					await checkServicePermissionAndAccess(ctx, serviceId, {
						deployment: ["read"],
					});
				} else {
					await checkPermission(ctx, { deployment: ["read"] });
				}
			}
			const deploymentsList = await db.query.deployments.findMany({
				where: eq(deployments[`${input.type}Id`], input.id),
				orderBy: desc(deployments.createdAt),
				with: {
					rollback: { columns: { fullContext: false } },
				},
			});
			return deploymentsList;
		}),
	killProcess: protectedProcedure
		.input(
			z.object({
				deploymentId: z.string().min(1),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			await assertDeploymentAccess(
				ctx,
				await findDeploymentOwnerById(input.deploymentId),
				"cancel",
			);
			const deployment = await findDeploymentById(input.deploymentId);

			if (
				IS_SERVERLESS &&
				(deployment.status === "running" || deployment.status === "queued")
			) {
				const { cancelServerlessDeployment } = await import(
					"@/server/queues/cancel-serverless-deployment.js"
				);
				const ok = await cancelServerlessDeployment(
					deployment.deploymentId,
					"Cancelled from deployment kill",
				);
				if (!ok) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Deployment is not active",
					});
				}
				await audit(ctx, {
					action: "cancel",
					resourceType: "deployment",
					resourceId: deployment.deploymentId,
				});
				return;
			}

			if (!deployment.pid || deployment.status !== "running") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Deployment is not running",
				});
			}

			const command = `kill -9 ${deployment.pid}`;
			if (deployment.schedule?.serverId) {
				await execAsyncRemote(deployment.schedule.serverId, command);
			} else {
				await execAsync(command);
			}

			await updateDeploymentStatus(deployment.deploymentId, "error");
			await audit(ctx, {
				action: "cancel",
				resourceType: "deployment",
				resourceId: deployment.deploymentId,
			});
		}),

	removeDeployment: protectedProcedure
		.input(
			z.object({
				deploymentId: z.string().min(1),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			await assertDeploymentAccess(
				ctx,
				await findDeploymentOwnerById(input.deploymentId),
				"cancel",
			);
			const deployment = await findDeploymentById(input.deploymentId);
			const result = await removeDeployment(input.deploymentId);
			await audit(ctx, {
				action: "delete",
				resourceType: "deployment",
				resourceId: deployment.deploymentId,
			});
			return result;
		}),

	pollLogs: protectedProcedure
		.input(
			z.object({
				deploymentId: z.string().min(1),
				afterSeq: z.number().int().min(0).default(0),
			}),
		)
		.query(async ({ input, ctx }) => {
			await assertDeploymentAccess(
				ctx,
				await findDeploymentOwnerById(input.deploymentId),
				"read",
			);
			const { listDeploymentLogsAfter } = await import(
				"@tapehost/server/queues/deployment-logs"
			);
			return listDeploymentLogsAfter(input.deploymentId, input.afterSeq);
		}),

	readLogs: protectedProcedure
		.input(
			z.object({
				deploymentId: z.string().min(1),
				tail: z.number().int().min(1).max(10000).default(100),
			}),
		)
		.query(async ({ input, ctx }) => {
			await assertDeploymentAccess(
				ctx,
				await findDeploymentOwnerById(input.deploymentId),
				"read",
			);
			const deployment = await findDeploymentById(input.deploymentId);

			if (!deployment.logPath) {
				return "";
			}

			const command = `tail -n ${input.tail} "${deployment.logPath}" 2>/dev/null || echo ""`;
			const serverId =
				deployment.serverId ||
				deployment.schedule?.serverId ||
				deployment.application?.serverId ||
				deployment.compose?.serverId;
			if (serverId) {
				const { stdout } = await execAsyncRemote(serverId, command);
				return stdout;
			}

			if (IS_CLOUD) {
				return "";
			}

			const { stdout } = await execAsync(command);
			return stdout;
		}),
});
