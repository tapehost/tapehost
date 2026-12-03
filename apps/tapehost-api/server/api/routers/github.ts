import {
	assertGitProviderAccess,
	canViewGitProviderSecrets,
	createGithub,
	findGithubById,
	getAccessibleGitProviderIds,
	getGithubBranches,
	getGithubRepositories,
	haveGithubRequirements,
	updateGithub,
	updateGitProvider,
} from "@tapehost/server";
import {
	buildGithubSetupState,
	isSafeGithubSetupReturnPath,
} from "@tapehost/server/utils/github-setup-state";
import { db } from "@tapehost/server/db";
import { IS_SERVERLESS } from "@tapehost/server/runtime/serverless";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
	createTRPCRouter,
	protectedProcedure,
	withPermission,
} from "@/server/api/trpc";
import { audit } from "@/server/api/utils/audit";
import {
	apiFindGithubBranches,
	apiFindOneGithub,
	apiUpdateGithub,
	github,
} from "@/server/db/schema";
import { syncGitProviderNameFromInstallation } from "@/server/utils/github-installation-display";
import {
	getPlatformGithubConfig,
	githubAppInstallUrl,
} from "@/server/utils/platform-github";
import {
	listUnlinkedPlatformInstallationIds,
	tryLinkPendingPlatformInstallation,
} from "@/server/utils/platform-github-install-sync";
import {
	getPublicAppUrl,
	isGithubPlatformConnectAllowed,
	isGithubWebhookOriginAllowed,
} from "@/server/utils/public-app-url";

export const githubRouter = createTRPCRouter({
	publicAppUrl: protectedProcedure.query(() => {
		const publicUrl = getPublicAppUrl();
		const webhookUrlValid = publicUrl
			? isGithubWebhookOriginAllowed(publicUrl)
			: false;
		const platformConnectAllowed = publicUrl
			? isGithubPlatformConnectAllowed(publicUrl)
			: false;
		let hint: string | null = null;
		if (!publicUrl) {
			hint =
				"Set TAPEHOST_PUBLIC_URL to the HTTPS URL GitHub can reach (your production host or an ngrok URL). Do not open Tapehost via 0.0.0.0.";
		} else if (!webhookUrlValid && platformConnectAllowed) {
			hint =
				"GitHub cannot send webhooks to localhost. Install and link repos here; use ngrok on TAPEHOST_PUBLIC_URL for push/PR auto-deploy.";
		} else if (!webhookUrlValid) {
			hint =
				"TAPEHOST_PUBLIC_URL must be publicly reachable on the Internet (not localhost, 127.0.0.1, or 0.0.0.0). Use ngrok for local dev.";
		}
		return { publicUrl, webhookUrlValid, platformConnectAllowed, hint };
	}),
	platformGithub: protectedProcedure.query(async ({ ctx }) => {
		const cfg = getPlatformGithubConfig();
		const publicUrl = getPublicAppUrl();
		const webhookUrlValid = publicUrl
			? isGithubWebhookOriginAllowed(publicUrl)
			: false;
		const platformConnectAllowed = publicUrl
			? isGithubPlatformConnectAllowed(publicUrl)
			: false;

		let pendingGithubId: string | null = null;
		let connected = false;
		if (cfg) {
			const rows = await db.query.github.findMany({
				where: eq(github.githubAppId, cfg.githubAppId),
				with: { gitProvider: true },
			});
			const orgRows = rows.filter(
				(row) =>
					row.gitProvider.organizationId === ctx.session.activeOrganizationId,
			);
			const pending = orgRows.find((row) => !row.githubInstallationId);
			if (pending) {
				const linked = await tryLinkPendingPlatformInstallation(
					pending.githubId,
					cfg,
				);
				if (linked) {
					connected = true;
				} else {
					pendingGithubId = pending.githubId;
				}
			}
			if (!connected) {
				connected = orgRows.some((row) => haveGithubRequirements(row));
			}
		}

		return {
			platformAppConfigured: !!cfg,
			serverless: IS_SERVERLESS,
			publicUrl,
			webhookUrlValid,
			platformConnectAllowed,
			appSlug: cfg?.appSlug ?? null,
			pendingGithubId,
			connected,
		};
	}),
	connectPlatformGithub: withPermission("gitProviders", "create")
		.input(
			z
				.object({
					additionalInstallation: z.boolean().optional(),
					returnTo: z
						.string()
						.max(512)
						.optional()
						.refine((v) => !v || isSafeGithubSetupReturnPath(v), {
							message: "Invalid return path",
						}),
				})
				.optional(),
		)
		.mutation(async ({ ctx, input }) => {
			const cfg = getPlatformGithubConfig();
			if (!cfg) {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message:
						"Platform GitHub App is not configured. Set TAPEHOST_GITHUB_* and TAPEHOST_PUBLIC_URL on the server.",
				});
			}

			const setupState = (githubId: string) =>
				buildGithubSetupState(githubId, input?.returnTo);
			const platformInstallUrl = (
				githubId: string,
				viaAccountPicker?: boolean,
			) =>
				githubAppInstallUrl(cfg.appSlug, setupState(githubId), {
					viaAccountPicker,
				});

			const publicUrl = getPublicAppUrl();
			if (!publicUrl || !isGithubPlatformConnectAllowed(publicUrl)) {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: !publicUrl
						? "Set TAPEHOST_PUBLIC_URL (e.g. http://localhost:5173 for local dev)."
						: "TAPEHOST_PUBLIC_URL must be a public HTTPS URL before connecting GitHub.",
				});
			}

			const rows = await db.query.github.findMany({
				where: eq(github.githubAppId, cfg.githubAppId),
				with: { gitProvider: true },
			});
			const orgProvider = rows.find(
				(row) =>
					row.gitProvider.organizationId === ctx.session.activeOrganizationId,
			);

			if (orgProvider) {
				if (
					haveGithubRequirements(orgProvider) &&
					!input?.additionalInstallation
				) {
					return {
						alreadyConnected: true as const,
						githubId: orgProvider.githubId,
						installUrl: null,
					};
				}
				if (
					haveGithubRequirements(orgProvider) &&
					input?.additionalInstallation
				) {
					const created = await createGithub(
						{
							name: cfg.name,
							githubAppName: cfg.githubAppName,
							githubAppId: cfg.githubAppId,
							githubClientId: cfg.githubClientId,
							githubClientSecret: cfg.githubClientSecret,
							githubWebhookSecret: cfg.githubWebhookSecret,
							githubPrivateKey: cfg.githubPrivateKey,
							githubUrl: cfg.githubUrl,
						},
						ctx.session.activeOrganizationId,
						ctx.user.id,
					);
					if (!created) {
						throw new TRPCError({
							code: "INTERNAL_SERVER_ERROR",
							message: "Failed to create GitHub provider",
						});
					}
					return {
						alreadyConnected: false as const,
						githubId: created.githubId,
						installUrl: platformInstallUrl(created.githubId, true),
					};
				}
				const linked = await tryLinkPendingPlatformInstallation(
					orgProvider.githubId,
					cfg,
				);
				if (linked) {
					return {
						alreadyConnected: true as const,
						githubId: orgProvider.githubId,
						installUrl: null,
					};
				}
				return {
					alreadyConnected: false as const,
					githubId: orgProvider.githubId,
					installUrl: platformInstallUrl(orgProvider.githubId),
				};
			}

			const created = await createGithub(
				{
					name: cfg.name,
					githubAppName: cfg.githubAppName,
					githubAppId: cfg.githubAppId,
					githubClientId: cfg.githubClientId,
					githubClientSecret: cfg.githubClientSecret,
					githubWebhookSecret: cfg.githubWebhookSecret,
					githubPrivateKey: cfg.githubPrivateKey,
					githubUrl: cfg.githubUrl,
				},
				ctx.session.activeOrganizationId,
				ctx.user.id,
			);

			if (!created) {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "Failed to create GitHub provider",
				});
			}

			await audit(ctx, {
				action: "create",
				resourceType: "gitProvider",
				resourceId: created.gitProviderId,
				resourceName: cfg.name,
			});

			return {
				alreadyConnected: false as const,
				githubId: created.githubId,
				installUrl: platformInstallUrl(created.githubId),
			};
		}),
	syncPlatformInstallation: withPermission("gitProviders", "create").mutation(
		async ({ ctx }) => {
			const cfg = getPlatformGithubConfig();
			if (!cfg) {
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: "Platform GitHub App is not configured.",
				});
			}

			const rows = await db.query.github.findMany({
				where: eq(github.githubAppId, cfg.githubAppId),
				with: { gitProvider: true },
			});
			const orgProvider = rows.find(
				(row) =>
					row.gitProvider.organizationId === ctx.session.activeOrganizationId,
			);
			if (!orgProvider) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "GitHub provider not found for this organization.",
				});
			}
			if (haveGithubRequirements(orgProvider)) {
				return {
					githubInstallationId: orgProvider.githubInstallationId,
					alreadyLinked: true,
				};
			}

			const unlinked = await listUnlinkedPlatformInstallationIds(cfg);
			if (unlinked.length === 0) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message:
						"No GitHub App installations found. Install the app on GitHub first.",
				});
			}

			const githubInstallationId = unlinked.at(-1);
			if (!githubInstallationId) {
				throw new TRPCError({
					code: "INTERNAL_SERVER_ERROR",
					message: "Could not resolve GitHub installation.",
				});
			}
			await updateGithub(orgProvider.githubId, { githubInstallationId });
			await syncGitProviderNameFromInstallation(
				orgProvider.gitProviderId,
				githubInstallationId,
			);

			return { githubInstallationId, alreadyLinked: false };
		},
	),
	one: protectedProcedure
		.input(apiFindOneGithub)
		.query(async ({ input, ctx }) => {
			const github = await findGithubById(input.githubId);
			await assertGitProviderAccess(ctx.session, github.gitProvider);

			if (!(await canViewGitProviderSecrets(ctx.session, github.gitProvider))) {
				return {
					...github,
					githubClientSecret: null,
					githubPrivateKey: null,
					githubWebhookSecret: null,
				};
			}

			return github;
		}),
	getGithubRepositories: protectedProcedure
		.input(apiFindOneGithub)
		.query(async ({ input, ctx }) => {
			const github = await findGithubById(input.githubId);
			await assertGitProviderAccess(ctx.session, github.gitProvider);
			return await getGithubRepositories(input.githubId);
		}),
	getGithubBranches: protectedProcedure
		.input(apiFindGithubBranches)
		.query(async ({ input, ctx }) => {
			if (input.githubId) {
				const github = await findGithubById(input.githubId);
				await assertGitProviderAccess(ctx.session, github.gitProvider);
			}
			return await getGithubBranches(input);
		}),
	githubProviders: protectedProcedure.query(async ({ ctx }) => {
		const platformCfg = getPlatformGithubConfig();
		if (platformCfg) {
			const platformRows = await db.query.github.findMany({
				where: eq(github.githubAppId, platformCfg.githubAppId),
				with: { gitProvider: true },
			});
			const pending = platformRows.find(
				(row) =>
					row.gitProvider.organizationId ===
						ctx.session.activeOrganizationId && !row.githubInstallationId,
			);
			if (pending) {
				await tryLinkPendingPlatformInstallation(
					pending.githubId,
					platformCfg,
				);
			}
		}

		const accessibleIds = await getAccessibleGitProviderIds(ctx.session);

		let result = await db.query.github.findMany({
			with: {
				gitProvider: true,
			},
		});

		result = result.filter(
			(provider) =>
				provider.gitProvider.organizationId ===
					ctx.session.activeOrganizationId &&
				accessibleIds.has(provider.gitProvider.gitProviderId),
		);

		const platformDefaultName = platformCfg?.name;

		const filtered = [];
		for (const provider of result.filter((p) => haveGithubRequirements(p))) {
			let displayName = provider.gitProvider.name;
			if (
				platformCfg &&
				provider.githubAppId === platformCfg.githubAppId &&
				provider.githubInstallationId &&
				platformDefaultName &&
				displayName === platformDefaultName
			) {
				const login = await syncGitProviderNameFromInstallation(
					provider.gitProvider.gitProviderId,
					provider.githubInstallationId,
				);
				if (login) {
					displayName = login;
				}
			}

			filtered.push({
				githubId: provider.githubId,
				githubUrl: provider.githubUrl,
				githubInstallationId: provider.githubInstallationId,
				gitProvider: {
					...provider.gitProvider,
					name: displayName,
				},
			});
		}

		return filtered;
	}),

	testConnection: protectedProcedure
		.input(apiFindOneGithub)
		.mutation(async ({ input, ctx }) => {
			try {
				const github = await findGithubById(input.githubId);
				await assertGitProviderAccess(ctx.session, github.gitProvider);
				const result = await getGithubRepositories(input.githubId);
				return `Found ${result.length} repositories`;
			} catch (err) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: err instanceof Error ? err?.message : `Error: ${err}`,
				});
			}
		}),
	update: withPermission("gitProviders", "create")
		.input(apiUpdateGithub)
		.mutation(async ({ input, ctx }) => {
			const existing = await findGithubById(input.githubId);
			await assertGitProviderAccess(ctx.session, existing.gitProvider);
			const { gitProviderId, ...data } = input;
			await updateGitProvider(existing.gitProvider.gitProviderId, {
				name: input.name,
				organizationId: ctx.session.activeOrganizationId,
			});

			await updateGithub(input.githubId, data);

			await audit(ctx, {
				action: "update",
				resourceType: "gitProvider",
				resourceId: existing.gitProvider.gitProviderId,
				resourceName: input.name,
			});
		}),
});
