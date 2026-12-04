import {
	createApplication,
	createBackup,
	createCompose,
	createDomain,
	createLibsql,
	createMariadb,
	createMongo,
	createMount,
	createMysql,
	createPort,
	createPostgres,
	createPreviewDeployment,
	createRedirect,
	createRedis,
	createSecurity,
	assertUserCanAccessProject,
	createProject,
	deleteProject,
	listProjectsForAccount,
	findApplicationById,
	findComposeById,
	findEnvironmentById,
	findLibsqlById,
	findMariadbById,
	findMongoById,
	findMySqlById,
	findPostgresById,
	findProjectById,
	findRedisById,
	findUserById,
	IS_CLOUD,
	IS_MANAGED_CLOUD,
	updateProjectById,
	updateUser,
} from "@tapehost/server";
import { db } from "@tapehost/server/db";
import {
	addNewEnvironment,
	addNewProject,
	checkPermission,
	checkProjectAccess,
	checkServicePermissionAndAccess,
	findMemberByUserId,
	getDomainRestriction,
	isDomainAllowed,
	previewViolation,
	stripTraefikLabels,
} from "@tapehost/server/services/permission";
import { serviceColumns } from "@tapehost/server/services/project";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import { TAPEHOST_WALLET_PROFILE_ONBOARDING_STEP } from "@/server/constants/wallet-auth";
import {
	createTRPCRouter,
	protectedProcedure,
	withPermission,
} from "@/server/api/trpc";
import { audit } from "@/server/api/utils/audit";
import {
	apiCreateProject,
	apiFindOneProject,
	apiRemoveProject,
	apiUpdateProject,
	applications,
	compose,
	environments,
	libsql,
	mariadb,
	mongo,
	mysql,
	postgres,
	projects,
	redis,
} from "@/server/db/schema";
import { getBillingStatus } from "@/server/utils/billing";
import { IS_SERVERLESS } from "@tapehost/server/runtime/serverless";
import { prepareProjectDeploy } from "@tapehost/server/services/project-deploy";
import { assertServiceCredentialAccess } from "@tapehost/server/services/service-credentials";
import type { DeploymentJob } from "@/server/queues/queue-types";
import { enqueuePostgresDeploymentJob } from "@/server/queues/postgres-deployment-queue";
import { myQueue } from "@/server/queues/queueSetup";
import { ensureCliProject } from "@/server/services/ensure-cli-project";
import { stagedCliZipExists } from "@/server/services/cli-source-staging";
import { createQueuedDeployment } from "@/server/services/deployment";
import {
	apiDeployProject,
	apiRedeployProject,
	apiSaveProjectGithub,
} from "@/server/db/schema/project";

export const projectRouter = createTRPCRouter({
	create: protectedProcedure
		.input(apiCreateProject)
		.mutation(async ({ ctx, input }) => {
			try {
				await checkProjectAccess(ctx, "create");

				const admin = await findUserById(ctx.user.ownerId);

				if (admin.serversQuantity === 0 && IS_MANAGED_CLOUD) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "No servers available, Please subscribe to a plan",
					});
				}

				if (!ctx.session.activeOrganizationId?.trim()) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Select an organization before creating a project",
					});
				}

				const project = await createProject(input, {
					ownerUserId: ctx.user.id,
					organizationId: ctx.session.activeOrganizationId,
				});
				await addNewProject(ctx, project.project.projectId);

				await audit(ctx, {
					action: "create",
					resourceType: "project",
					resourceId: project.project.projectId,
					resourceName: project.project.name,
				});
				return project;
			} catch (error) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: `Error creating the project: ${error instanceof Error ? error.message : error}`,
					cause: error,
				});
			}
		}),

	one: protectedProcedure
		.input(apiFindOneProject)
		.query(async ({ input, ctx }) => {
			if (IS_SERVERLESS) {
				const project = await findProjectById(input.projectId);
				assertUserCanAccessProject(
					project,
					ctx.session.activeOrganizationId,
				);
				return project;
			}
			if (ctx.user.role !== "owner" && ctx.user.role !== "admin") {
				const { accessedServices, accessedProjects } = await findMemberByUserId(
					ctx.user.id,
					ctx.session.activeOrganizationId,
				);

				if (!accessedProjects.includes(input.projectId)) {
					throw new TRPCError({
						code: "UNAUTHORIZED",
						message: "You don't have access to this project",
					});
				}

				const project = await db.query.projects.findFirst({
					where: and(
						eq(projects.projectId, input.projectId),
						eq(projects.organizationId, ctx.session.activeOrganizationId),
					),
					with: {
						environments: {
							with: {
								applications: {
									columns: {
										...serviceColumns,
										applicationId: true,
										icon: true,
									},
									with: { server: { columns: { name: true } } },
									where: buildServiceFilter(
										applications.applicationId,
										accessedServices,
									),
								},
								compose: {
									columns: {
										...serviceColumns,
										composeId: true,
										composeStatus: true,
									},
									with: { server: { columns: { name: true } } },
									where: buildServiceFilter(
										compose.composeId,
										accessedServices,
									),
								},
								libsql: {
									columns: { ...serviceColumns, libsqlId: true },
									with: { server: { columns: { name: true } } },
									where: buildServiceFilter(libsql.libsqlId, accessedServices),
								},
								mariadb: {
									columns: { ...serviceColumns, mariadbId: true },
									with: { server: { columns: { name: true } } },
									where: buildServiceFilter(
										mariadb.mariadbId,
										accessedServices,
									),
								},
								mongo: {
									columns: { ...serviceColumns, mongoId: true },
									with: { server: { columns: { name: true } } },
									where: buildServiceFilter(mongo.mongoId, accessedServices),
								},
								mysql: {
									columns: { ...serviceColumns, mysqlId: true },
									with: { server: { columns: { name: true } } },
									where: buildServiceFilter(mysql.mysqlId, accessedServices),
								},
								postgres: {
									columns: { ...serviceColumns, postgresId: true },
									with: { server: { columns: { name: true } } },
									where: buildServiceFilter(
										postgres.postgresId,
										accessedServices,
									),
								},
								redis: {
									columns: { ...serviceColumns, redisId: true },
									with: { server: { columns: { name: true } } },
									where: buildServiceFilter(redis.redisId, accessedServices),
								},
							},
						},
						projectTags: {
							with: {
								tag: true,
							},
						},
					},
				});

				if (!project) {
					throw new TRPCError({
						code: "NOT_FOUND",
						message: "Project not found",
					});
				}
				return project;
			}
			const project = await findProjectById(input.projectId);
			assertUserCanAccessProject(project, ctx.session.activeOrganizationId);
			return project;
		}),
	all: protectedProcedure.query(async ({ ctx }) => {
		if (IS_SERVERLESS) {
			return listProjectsForAccount(ctx.session.activeOrganizationId);
		}

		if (ctx.user.role !== "owner" && ctx.user.role !== "admin") {
			const { accessedProjects, accessedEnvironments, accessedServices } =
				await findMemberByUserId(ctx.user.id, ctx.session.activeOrganizationId);

			if (accessedProjects.length === 0) {
				return [];
			}

			const environmentFilter =
				accessedEnvironments.length === 0
					? sql`false`
					: sql`${environments.environmentId} IN (${sql.join(
							accessedEnvironments.map((envId) => sql`${envId}`),
							sql`, `,
						)})`;

			return await db.query.projects.findMany({
				where: and(
					sql`${projects.projectId} IN (${sql.join(
						accessedProjects.map((projectId) => sql`${projectId}`),
						sql`, `,
					)})`,
					eq(projects.organizationId, ctx.session.activeOrganizationId),
				),
				with: {
					environments: {
						where: environmentFilter,
						with: {
							applications: {
								where: buildServiceFilter(
									applications.applicationId,
									accessedServices,
								),
								columns: {
									applicationId: true,
									name: true,
									applicationStatus: true,
									sourceType: true,
									owner: true,
									repository: true,
									gitlabOwner: true,
									gitlabRepository: true,
								},
							},
							libsql: {
								where: buildServiceFilter(libsql.libsqlId, accessedServices),
								columns: {
									libsqlId: true,
									name: true,
									applicationStatus: true,
								},
							},
							mariadb: {
								where: buildServiceFilter(mariadb.mariadbId, accessedServices),
								columns: {
									mariadbId: true,
									name: true,
									applicationStatus: true,
								},
							},
							mongo: {
								where: buildServiceFilter(mongo.mongoId, accessedServices),
								columns: {
									mongoId: true,
									name: true,
									applicationStatus: true,
								},
							},
							mysql: {
								where: buildServiceFilter(mysql.mysqlId, accessedServices),
								columns: {
									mysqlId: true,
									name: true,
									applicationStatus: true,
								},
							},
							postgres: {
								where: buildServiceFilter(
									postgres.postgresId,
									accessedServices,
								),
								columns: {
									postgresId: true,
									name: true,
									applicationStatus: true,
								},
							},
							redis: {
								where: buildServiceFilter(redis.redisId, accessedServices),
								columns: {
									redisId: true,
									name: true,
									applicationStatus: true,
								},
							},
							compose: {
								where: buildServiceFilter(compose.composeId, accessedServices),
								columns: {
									composeId: true,
									name: true,
									composeStatus: true,
								},
							},
						},
						columns: {
							environmentId: true,
							isDefault: true,
							name: true,
						},
					},
					projectTags: {
						with: {
							tag: true,
						},
					},
				},
				orderBy: desc(projects.createdAt),
			});
		}

		return await db.query.projects.findMany({
			with: {
				environments: {
					with: {
						applications: {
							columns: {
								applicationId: true,
								name: true,
								applicationStatus: true,
								sourceType: true,
								owner: true,
								repository: true,
								gitlabOwner: true,
								gitlabRepository: true,
							},
						},
						mariadb: {
							columns: {
								mariadbId: true,
								name: true,
							},
						},
						mongo: {
							columns: {
								mongoId: true,
								name: true,
							},
						},
						mysql: {
							columns: {
								mysqlId: true,
								name: true,
							},
						},
						postgres: {
							columns: {
								postgresId: true,
								name: true,
							},
						},
						redis: {
							columns: {
								redisId: true,
								name: true,
							},
						},
						compose: {
							columns: {
								composeId: true,
								name: true,
								composeStatus: true,
							},
						},
						libsql: {
							columns: {
								libsqlId: true,
								name: true,
							},
						},
					},
					columns: {
						name: true,
						environmentId: true,
						isDefault: true,
					},
				},
				projectTags: {
					with: {
						tag: true,
					},
				},
			},
			where: eq(projects.organizationId, ctx.session.activeOrganizationId),
			orderBy: desc(projects.createdAt),
		});
	}),

	allForPermissions: withPermission("member", "update").query(
		async ({ ctx }) => {
			return await db.query.projects.findMany({
				where: eq(projects.organizationId, ctx.session.activeOrganizationId),
				orderBy: desc(projects.createdAt),
				columns: {
					projectId: true,
					name: true,
				},
				with: {
					environments: {
						columns: {
							environmentId: true,
							name: true,
							isDefault: true,
						},
						with: {
							applications: {
								columns: {
									applicationId: true,
									appName: true,
									name: true,
									createdAt: true,
									applicationStatus: true,
									description: true,
									serverId: true,
								},
							},
							mariadb: {
								columns: {
									mariadbId: true,
									appName: true,
									name: true,
									createdAt: true,
									applicationStatus: true,
									description: true,
									serverId: true,
								},
							},
							postgres: {
								columns: {
									postgresId: true,
									appName: true,
									name: true,
									createdAt: true,
									applicationStatus: true,
									description: true,
									serverId: true,
								},
							},
							mysql: {
								columns: {
									mysqlId: true,
									appName: true,
									name: true,
									createdAt: true,
									applicationStatus: true,
									description: true,
									serverId: true,
								},
							},
							mongo: {
								columns: {
									mongoId: true,
									appName: true,
									name: true,
									createdAt: true,
									applicationStatus: true,
									description: true,
									serverId: true,
								},
							},
							redis: {
								columns: {
									redisId: true,
									appName: true,
									name: true,
									createdAt: true,
									applicationStatus: true,
									description: true,
									serverId: true,
								},
							},
							compose: {
								columns: {
									composeId: true,
									appName: true,
									name: true,
									createdAt: true,
									composeStatus: true,
									description: true,
									serverId: true,
								},
							},
							libsql: {
								columns: {
									libsqlId: true,
									appName: true,
									name: true,
									createdAt: true,
									applicationStatus: true,
									description: true,
									serverId: true,
								},
							},
						},
					},
				},
			});
		},
	),

	homeStats: protectedProcedure.query(async ({ ctx }) => {
		if (IS_SERVERLESS) {
			const rows = await listProjectsForAccount(ctx.session.activeOrganizationId);
			const status = { running: 0, error: 0, idle: 0 };
			for (const p of rows) {
				if (p.deployStatus === "done") status.running++;
				else if (p.deployStatus === "error") status.error++;
				else status.idle++;
			}
			return {
				projects: rows.length,
				environments: 0,
				applications: rows.length,
				compose: 0,
				databases: 0,
				services: rows.length,
				status,
			};
		}

		const isPrivileged = ctx.user.role === "owner" || ctx.user.role === "admin";

		let accessedProjects: string[] = [];
		let accessedEnvironments: string[] = [];
		let accessedServices: string[] = [];

		if (!isPrivileged) {
			const member = await findMemberByUserId(
				ctx.user.id,
				ctx.session.activeOrganizationId,
			);
			accessedProjects = member.accessedProjects;
			accessedEnvironments = member.accessedEnvironments;
			accessedServices = member.accessedServices;

			if (accessedProjects.length === 0) {
				return {
					projects: 0,
					environments: 0,
					applications: 0,
					compose: 0,
					databases: 0,
					services: 0,
					status: { running: 0, error: 0, idle: 0 },
				};
			}
		}

		const projectIdFilter = isPrivileged
			? eq(projects.organizationId, ctx.session.activeOrganizationId)
			: and(
					sql`${projects.projectId} IN (${sql.join(
						accessedProjects.map((id) => sql`${id}`),
						sql`, `,
					)})`,
					eq(projects.organizationId, ctx.session.activeOrganizationId),
				);

		const environmentFilter = isPrivileged
			? undefined
			: accessedEnvironments.length === 0
				? sql`false`
				: sql`${environments.environmentId} IN (${sql.join(
						accessedEnvironments.map((envId) => sql`${envId}`),
						sql`, `,
					)})`;

		const applyFilter = (col: AnyPgColumn) =>
			isPrivileged ? undefined : buildServiceFilter(col, accessedServices);

		const rows = await db.query.projects.findMany({
			where: projectIdFilter,
			columns: { projectId: true },
			with: {
				environments: {
					where: environmentFilter,
					columns: { environmentId: true },
					with: {
						applications: {
							where: applyFilter(applications.applicationId),
							columns: { applicationStatus: true },
						},
						compose: {
							where: applyFilter(compose.composeId),
							columns: { composeStatus: true },
						},
						libsql: {
							where: applyFilter(libsql.libsqlId),
							columns: { applicationStatus: true },
						},
						mariadb: {
							where: applyFilter(mariadb.mariadbId),
							columns: { applicationStatus: true },
						},
						mongo: {
							where: applyFilter(mongo.mongoId),
							columns: { applicationStatus: true },
						},
						mysql: {
							where: applyFilter(mysql.mysqlId),
							columns: { applicationStatus: true },
						},
						postgres: {
							where: applyFilter(postgres.postgresId),
							columns: { applicationStatus: true },
						},
						redis: {
							where: applyFilter(redis.redisId),
							columns: { applicationStatus: true },
						},
					},
				},
			},
		});

		let applicationsCount = 0;
		let composeCount = 0;
		let databasesCount = 0;
		let environmentsCount = 0;
		const status = { running: 0, error: 0, idle: 0 };
		const bump = (s?: string | null) => {
			if (s === "done") status.running++;
			else if (s === "error") status.error++;
			else status.idle++;
		};

		for (const project of rows) {
			for (const env of project.environments) {
				environmentsCount++;
				applicationsCount += env.applications.length;
				composeCount += env.compose.length;
				databasesCount +=
					env.libsql.length +
					env.mariadb.length +
					env.mongo.length +
					env.mysql.length +
					env.postgres.length +
					env.redis.length;

				for (const a of env.applications) bump(a.applicationStatus);
				for (const c of env.compose) bump(c.composeStatus);
				for (const s of env.libsql) bump(s.applicationStatus);
				for (const s of env.mariadb) bump(s.applicationStatus);
				for (const s of env.mongo) bump(s.applicationStatus);
				for (const s of env.mysql) bump(s.applicationStatus);
				for (const s of env.postgres) bump(s.applicationStatus);
				for (const s of env.redis) bump(s.applicationStatus);
			}
		}

		return {
			projects: rows.length,
			environments: environmentsCount,
			applications: applicationsCount,
			compose: composeCount,
			databases: databasesCount,
			services: applicationsCount + composeCount + databasesCount,
			status,
		};
	}),

	onboardingStatus: protectedProcedure.query(async ({ ctx }) => {
		if (!ctx.session.activeOrganizationId?.trim()) {
			throw new TRPCError({
				code: "BAD_REQUEST",
				message: "No active organization",
			});
		}
		const projectWhere = eq(
			projects.organizationId,
			ctx.session.activeOrganizationId,
		);
		const projectCountRows = await db
			.select({ projectCount: sql<number>`count(*)::int` })
			.from(projects)
			.where(projectWhere);
		const projectCount = projectCountRows[0]?.projectCount ?? 0;

		const billingStatus = await getBillingStatus(ctx.user.ownerId);
		const currentUser = await findUserById(ctx.user.id);

		const isOwner = ctx.user.role === "owner";
		const billingGatePassed = IS_MANAGED_CLOUD
			? !billingStatus.hasActiveAccess
			: true;
		const isFreshAccount = projectCount === 0 && billingGatePassed;
		const isWalletProfileStep =
			currentUser.onboardingStep === TAPEHOST_WALLET_PROFILE_ONBOARDING_STEP;
		const isMidOnboarding =
			IS_MANAGED_CLOUD &&
			!!currentUser.onboardingStep &&
			!isWalletProfileStep;

		return {
			// Cloud setup wizard only — do not trap serverless / wallet-first users on home.
			shouldShowOnboarding:
				IS_MANAGED_CLOUD &&
				isOwner &&
				!currentUser.onboardingCompletedAt &&
				(isFreshAccount || isMidOnboarding),
			onboardingStep: currentUser.onboardingStep,
			projectCount,
			...billingStatus,
		};
	}),

	saveOnboardingStep: protectedProcedure
		.input(z.object({ step: z.string().min(1).max(60) }))
		.mutation(async ({ ctx, input }) => {
			await updateUser(ctx.user.id, { onboardingStep: input.step });
			return { ok: true };
		}),

	completeOnboarding: protectedProcedure.mutation(async ({ ctx }) => {
		await updateUser(ctx.user.id, {
			onboardingCompletedAt: new Date(),
			onboardingStep: null,
		});
		return { ok: true };
	}),

	search: protectedProcedure
		.input(
			z.object({
				q: z.string().optional(),
				name: z.string().optional(),
				description: z.string().optional(),
				limit: z.number().min(1).max(100).default(20),
				offset: z.number().min(0).default(0),
			}),
		)
		.query(async ({ ctx, input }) => {
			const baseConditions = [
				eq(projects.organizationId, ctx.session.activeOrganizationId),
			];

			if (input.q?.trim()) {
				const term = `%${input.q.trim()}%`;
				baseConditions.push(
					or(
						ilike(projects.name, term),
						ilike(projects.description ?? "", term),
					)!,
				);
			}

			if (input.name?.trim()) {
				baseConditions.push(ilike(projects.name, `%${input.name.trim()}%`));
			}
			if (input.description?.trim()) {
				baseConditions.push(
					ilike(projects.description ?? "", `%${input.description.trim()}%`),
				);
			}

			if (
				!IS_SERVERLESS &&
				ctx.user.role !== "owner" &&
				ctx.user.role !== "admin"
			) {
				const { accessedProjects } = await findMemberByUserId(
					ctx.user.id,
					ctx.session.activeOrganizationId,
				);
				if (accessedProjects.length === 0) return { items: [], total: 0 };
				baseConditions.push(
					sql`${projects.projectId} IN (${sql.join(
						accessedProjects.map((id) => sql`${id}`),
						sql`, `,
					)})`,
				);
			}

			const where = and(...baseConditions);

			const [items, countResult] = await Promise.all([
				db.query.projects.findMany({
					where,
					limit: input.limit,
					offset: input.offset,
					orderBy: desc(projects.createdAt),
					columns: {
						projectId: true,
						name: true,
						description: true,
						createdAt: true,
						organizationId: true,
						env: true,
					},
				}),
				db
					.select({ count: sql<number>`count(*)::int` })
					.from(projects)
					.where(where),
			]);

			return {
				items,
				total: countResult[0]?.count ?? 0,
			};
		}),

	remove: protectedProcedure
		.input(apiRemoveProject)
		.mutation(async ({ input, ctx }) => {
			try {
				const currentProject = await findProjectById(input.projectId);
				assertUserCanAccessProject(
					currentProject,
					ctx.session.activeOrganizationId,
				);
				await checkProjectAccess(ctx, "delete", input.projectId);
				const deletedProject = await deleteProject(input.projectId);

				await audit(ctx, {
					action: "delete",
					resourceType: "project",
					resourceId: currentProject.projectId,
					resourceName: currentProject.name,
				});
				return deletedProject;
			} catch (error) {
				throw error;
			}
		}),
	update: protectedProcedure
		.input(apiUpdateProject)
		.mutation(async ({ input, ctx }) => {
			try {
				const currentProject = await findProjectById(input.projectId);
				assertUserCanAccessProject(
					currentProject,
					ctx.session.activeOrganizationId,
				);

				if (
					!IS_SERVERLESS &&
					ctx.user.role !== "owner" &&
					ctx.user.role !== "admin"
				) {
					const { accessedProjects } = await findMemberByUserId(
						ctx.user.id,
						ctx.session.activeOrganizationId,
					);
					if (!accessedProjects.includes(input.projectId)) {
						throw new TRPCError({
							code: "UNAUTHORIZED",
							message: "You don't have access to this project",
						});
					}
				}

				if (input.env !== undefined) {
					await checkPermission(ctx, { projectEnvVars: ["write"] });
				}

				const project = await updateProjectById(input.projectId, {
					...input,
				});

				if (project) {
					await audit(ctx, {
						action: "update",
						resourceType: "project",
						resourceId: input.projectId,
						resourceName: project.name,
					});
				}
				return project;
			} catch (error) {
				throw error;
			}
		}),
	githubHeadCommit: protectedProcedure
		.input(apiFindOneProject)
		.query(async ({ input, ctx }) => {
			const project = await findProjectById(input.projectId);
			assertUserCanAccessProject(project, ctx.session.activeOrganizationId);
			if (
				!project.owner?.trim() ||
				!project.repository?.trim() ||
				!project.githubId?.trim() ||
				!project.branch?.trim()
			) {
				return null;
			}
			const { getGithubBranchHeadCommit } = await import(
				"@/server/utils/providers/github"
			);
			try {
				return await getGithubBranchHeadCommit({
					githubId: project.githubId,
					owner: project.owner,
					repo: project.repository,
					branch: project.branch,
				});
			} catch {
				return null;
			}
		}),

	saveGithub: protectedProcedure
		.input(apiSaveProjectGithub)
		.mutation(async ({ input, ctx }) => {
			const project = await findProjectById(input.projectId);
			assertUserCanAccessProject(project, ctx.session.activeOrganizationId);
			await assertServiceCredentialAccess(ctx.session, input);
			await updateProjectById(input.projectId, {
				repository: input.repository,
				branch: input.branch,
				sourceType: "github",
				owner: input.owner,
				buildPath: input.buildPath,
				githubId: input.githubId,
				enableSubmodules: input.enableSubmodules,
			});
			await audit(ctx, {
				action: "update",
				resourceType: "project",
				resourceId: project.projectId,
				resourceName: project.name,
			});
			return findProjectById(input.projectId);
		}),

	deploy: protectedProcedure
		.input(apiDeployProject)
		.mutation(async ({ input, ctx }) => {
			const { unit } = await prepareProjectDeploy(input, ctx);
			const { validateDeploymentGasEnqueue } = await import(
				"@tapehost/server/lib/operator-publishing/validate-deployment-gas-enqueue"
			);
			try {
				await validateDeploymentGasEnqueue({
					projectId: input.projectId,
					customerUserId: ctx.user.id,
					gasPreflightAck: input.gasPreflightAck,
					networkProfile: input.networkProfile,
				});
			} catch (error) {
				throwDeploymentGasValidationError(error);
			}
			const jobData: DeploymentJob = {
				projectId: input.projectId,
				titleLog: input.title || "Manual deployment",
				descriptionLog: input.description || "",
				type: "deploy",
				applicationType: "project",
				gasPreflightAck: input.gasPreflightAck,
				networkProfile: input.networkProfile,
			};
			await myQueue.add("deployments", jobData, {
				removeOnComplete: true,
				removeOnFail: true,
			});
			await audit(ctx, {
				action: "deploy",
				resourceType: "project",
				resourceId: unit.projectId,
				resourceName: unit.appName,
			});
			return true;
		}),

	redeploy: protectedProcedure
		.input(apiRedeployProject)
		.mutation(async ({ input, ctx }) => {
			const { unit } = await prepareProjectDeploy(
				{ ...input, title: input.title || "Rebuild deployment" },
				ctx,
			);
			const { validateDeploymentGasEnqueue } = await import(
				"@tapehost/server/lib/operator-publishing/validate-deployment-gas-enqueue"
			);
			try {
				await validateDeploymentGasEnqueue({
					projectId: input.projectId,
					customerUserId: ctx.user.id,
					gasPreflightAck: input.gasPreflightAck,
					networkProfile: input.networkProfile,
				});
			} catch (error) {
				throwDeploymentGasValidationError(error);
			}
			if (unit.sourceType === "cli") {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message:
						"CLI projects are redeployed from the CLI (tapehost deploy); their source is not stored on the server",
				});
			}
			const jobData: DeploymentJob = {
				projectId: input.projectId,
				titleLog: input.title || "Rebuild deployment",
				descriptionLog: input.description || "",
				type: "redeploy",
				applicationType: "project",
				gasPreflightAck: input.gasPreflightAck,
				networkProfile: input.networkProfile,
			};
			if (unit.sourceType === "studio") {
				const deployment = await createQueuedDeployment({
					projectId: input.projectId,
					title: input.title || "Rebuild deployment",
					description: input.description || "",
					targetNetworkProfile: input.networkProfile,
					source: "studio",
				});
				await enqueuePostgresDeploymentJob(jobData, {
					deploymentId: deployment.deploymentId,
				});
			} else {
				await myQueue.add("deployments", jobData, {
					removeOnComplete: true,
					removeOnFail: true,
				});
			}
			await audit(ctx, {
				action: "rebuild",
				resourceType: "project",
				resourceId: unit.projectId,
				resourceName: unit.appName,
			});
			return true;
		}),

	ensureCliProject: protectedProcedure
		.input(
			z.object({
				name: z.string().min(1).max(128),
				buildPath: z.string().optional(),
			}),
		)
		.mutation(async ({ input, ctx }) => ensureCliProject(ctx, input)),

	reserveCliDeploy: protectedProcedure
		.input(apiDeployProject)
		.mutation(async ({ input, ctx }) => {
			const project = await findProjectById(input.projectId);
			assertUserCanAccessProject(project, ctx.session.activeOrganizationId);
			if (project.sourceType !== "cli" && project.sourceType !== "studio") {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: "reserveCliDeploy requires a CLI- or Studio-sourced project",
				});
			}
			const { validateDeploymentGasEnqueue } = await import(
				"@tapehost/server/lib/operator-publishing/validate-deployment-gas-enqueue"
			);
			try {
				await validateDeploymentGasEnqueue({
					projectId: input.projectId,
					customerUserId: ctx.user.id,
					gasPreflightAck: input.gasPreflightAck,
					networkProfile: input.networkProfile,
				});
			} catch (error) {
				throwDeploymentGasValidationError(error);
			}
			const deployment = await createQueuedDeployment({
				projectId: input.projectId,
				title: input.title || "tapehost deploy",
				description: input.description || "Waiting for source upload",
				targetNetworkProfile: input.networkProfile,
			});
			return { deploymentId: deployment.deploymentId };
		}),

	commitCliDeploy: protectedProcedure
		.input(
			apiDeployProject.extend({
				deploymentId: z.string().min(1),
			}),
		)
		.mutation(async ({ input, ctx }) => {
			const project = await findProjectById(input.projectId);
			assertUserCanAccessProject(project, ctx.session.activeOrganizationId);
			if (project.sourceType !== "cli" && project.sourceType !== "studio") {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: "commitCliDeploy requires a CLI- or Studio-sourced project",
				});
			}
			if (!(await stagedCliZipExists(input.deploymentId))) {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: "Upload CLI source before starting the deployment",
				});
			}
			const jobData: DeploymentJob = {
				projectId: input.projectId,
				titleLog: "tapehost deploy",
				descriptionLog: "Deployed via tapehost CLI",
				type: "deploy",
				applicationType: "project",
				gasPreflightAck: input.gasPreflightAck,
				networkProfile: input.networkProfile,
			};
			await enqueuePostgresDeploymentJob(jobData, {
				deploymentId: input.deploymentId,
			});
			return true;
		}),

});

function throwDeploymentGasValidationError(error: unknown): never {
	const message =
		error instanceof Error ? error.message : "deployment gas preflight failed";
	throw new TRPCError({
		code: "PRECONDITION_FAILED",
		message,
	});
}

function buildServiceFilter(
	fieldName: AnyPgColumn,
	accessedServices: string[],
) {
	return accessedServices.length === 0
		? sql`false`
		: sql`${fieldName} IN (${sql.join(
				accessedServices.map((serviceId) => sql`${serviceId}`),
				sql`, `,
			)})`;
}
