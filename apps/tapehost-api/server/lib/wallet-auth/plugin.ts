import { randomBytes } from "node:crypto";
import {
	createAuthEndpoint,
	APIError,
	getIp,
	getSessionFromCtx,
} from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import {
	TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_MAX,
	TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_WINDOW_SEC,
	TAPEHOST_WALLET_AUTH_VERIFY_RATE_LIMIT_MAX,
	TAPEHOST_WALLET_AUTH_VERIFY_RATE_LIMIT_WINDOW_SEC,
	TAPEHOST_WALLET_CHALLENGE_TTL_SEC,
	TAPEHOST_WALLET_SIWE_DEFAULT_CHAIN_ID,
	TAPEHOST_WALLET_SIWE_NONCE_ENTROPY_BYTES,
	TAPEHOST_WALLET_CHALLENGE_PURPOSE_DELETE,
	TAPEHOST_WALLET_CHALLENGE_PURPOSE_LINK,
	TAPEHOST_WALLET_CHALLENGE_PURPOSE_LOGIN,
	TAPEHOST_WALLET_DELETE_SIWE_STATEMENT,
	TAPEHOST_WALLET_LINK_SIWE_STATEMENT,
	TAPEHOST_WALLET_PROFILE_ONBOARDING_STEP,
	TAPEHOST_WALLET_SIWE_PROVIDER_ID,
	parseWalletSiweChainIds,
} from "../../constants/wallet-auth";
import { db } from "../../db";
import { account, member, user, walletAuthChallenge } from "../../db/schema";
import { createAuditLog } from "../../services/proprietary/audit-log";
import { normalizeWalletAddress, normalizeWalletAddressLower } from "./addresses";
import { assertOriginAllowed, parseRequestOrigin } from "./origin";
import { checkRateLimit } from "./rate-limit";
import {
	assertSiweMessageMatchesChallenge,
	buildSiweChallengeMessage,
} from "./siwe-message";
import { auditUserEmailLabel } from "./user-contact";
import { walletSyntheticEmail } from "./synthetic-email";
import {
	assertSelfServiceAccountDeletionAllowed,
	deleteAccount,
} from "../../utils/account-deletion";
import {
	assertWalletLinkable,
	siweAccountId,
} from "./link-accounts";
import { verifyMessage } from "viem";

const walletAddressSchema = z
	.string()
	.regex(/^0x[a-fA-F0-9]{40}$/i, "Invalid wallet address");

const challengeBodySchema = z.object({
	walletAddress: walletAddressSchema,
	chainId: z.number().int().positive().optional(),
});

const verifyBodySchema = z.object({
	challengeId: z.string().min(1),
	message: z.string().min(1),
	signature: z
		.string()
		.regex(/^0x[a-fA-F0-9]+$/i, "Invalid signature encoding"),
});

const resolveAllowedOrigins = (ctx: {
	context: { baseURL?: string; trustedOrigins?: string[] };
}): string[] => {
	const fromCtx = ctx.context.trustedOrigins ?? [];
	const base = ctx.context.baseURL;
	const origins = new Set<string>(fromCtx);
	if (base) {
		try {
			origins.add(new URL(base).origin);
		} catch {
			// ignore
		}
	}
	return [...origins];
};

const findUserBySiweAccount = async (
	walletAddress: string,
	chainId: number,
) => {
	const accountId = `${walletAddress}:${chainId}`;
	const linked = await db.query.account.findFirst({
		where: and(
			eq(account.providerId, TAPEHOST_WALLET_SIWE_PROVIDER_ID),
			eq(account.accountId, accountId),
		),
		columns: { userId: true },
	});
	if (linked) {
		return db.query.user.findFirst({ where: eq(user.id, linked.userId) });
	}
	const byPrimary = await db.query.user.findFirst({
		where: eq(
			user.primaryWalletAddress,
			normalizeWalletAddressLower(walletAddress),
		),
	});
	return byPrimary ?? null;
};

export const tapehostWalletAuthPlugin = () => ({
	id: "tapehost-wallet-auth",
	endpoints: {
		walletChallenge: createAuthEndpoint(
			"/wallet/challenge",
			{
				method: "POST",
				body: challengeBodySchema,
				metadata: { scope: "server" },
			},
			async (ctx) => {
				const ip =
					getIp(ctx.request?.headers ?? ctx.headers, ctx.context.options) ?? "";
				if (
					!checkRateLimit(
						`wallet-challenge:ip:${ip}`,
						TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_WINDOW_SEC,
						TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_MAX,
					)
				) {
					throw new APIError("TOO_MANY_REQUESTS", {
						message: "Too many challenge requests",
					});
				}

				const walletAddress = normalizeWalletAddress(ctx.body.walletAddress);
				const chainId = ctx.body.chainId ?? TAPEHOST_WALLET_SIWE_DEFAULT_CHAIN_ID;
				const allowedChains = parseWalletSiweChainIds();
				if (!allowedChains.includes(chainId)) {
					throw new APIError("BAD_REQUEST", {
						message: "Chain ID is not allowed",
					});
				}

				if (
					!checkRateLimit(
						`wallet-challenge:addr:${walletAddress.toLowerCase()}`,
						TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_WINDOW_SEC,
						TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_MAX,
					)
				) {
					throw new APIError("TOO_MANY_REQUESTS", {
						message: "Too many challenge requests for this wallet",
					});
				}

				const origin = parseRequestOrigin(ctx.headers?.get("origin"));
				const { domain, uri } = assertOriginAllowed(
					origin,
					resolveAllowedOrigins(ctx),
				);

				const nonce = randomBytes(TAPEHOST_WALLET_SIWE_NONCE_ENTROPY_BYTES).toString(
					"hex",
				);
				const issuedAt = new Date();
				const expiresAt = new Date(
					issuedAt.getTime() + TAPEHOST_WALLET_CHALLENGE_TTL_SEC * 1000,
				);

				const built = buildSiweChallengeMessage({
					domain,
					uri,
					walletAddress,
					chainId,
					nonce,
					issuedAt,
					expirationTime: expiresAt,
				});

				const challenge = await db
					.insert(walletAuthChallenge)
					.values({
						nonce,
						walletAddress: walletAddress.toLowerCase(),
						chainId,
						domain,
						uri,
						expiresAt,
						requestIp: ip || null,
						purpose: TAPEHOST_WALLET_CHALLENGE_PURPOSE_LOGIN,
					})
					.returning()
					.then((rows) => rows[0]);

				if (!challenge) {
					throw new APIError("INTERNAL_SERVER_ERROR", {
						message: "Failed to create challenge",
					});
				}

				return ctx.json({
					challengeId: challenge.id,
					message: built.message,
					chainId,
					expiresAt: challenge.expiresAt.toISOString(),
				});
			},
		),
		walletVerify: createAuthEndpoint(
			"/wallet/verify",
			{
				method: "POST",
				body: verifyBodySchema,
				requireRequest: true,
				metadata: { scope: "server" },
			},
			async (ctx) => {
				const ip =
					getIp(ctx.request?.headers ?? ctx.headers, ctx.context.options) ?? "";
				if (
					!checkRateLimit(
						`wallet-verify:ip:${ip}`,
						TAPEHOST_WALLET_AUTH_VERIFY_RATE_LIMIT_WINDOW_SEC,
						TAPEHOST_WALLET_AUTH_VERIFY_RATE_LIMIT_MAX,
					)
				) {
					throw new APIError("TOO_MANY_REQUESTS", {
						message: "Too many verification attempts",
					});
				}

				const { challengeId, message, signature } = ctx.body;

				const verifyResult = await db.transaction(async (tx) => {
					const [locked] = await tx
						.select()
						.from(walletAuthChallenge)
						.where(
							and(
								eq(walletAuthChallenge.id, challengeId),
								isNull(walletAuthChallenge.consumedAt),
								sql`${walletAuthChallenge.expiresAt} > now()`,
							),
						)
						.for("update");

					if (!locked) {
						throw new APIError("UNAUTHORIZED", {
							message: "Invalid or expired challenge",
							code: "INVALID_CHALLENGE",
						});
					}

					if (locked.purpose !== TAPEHOST_WALLET_CHALLENGE_PURPOSE_LOGIN) {
						throw new APIError("BAD_REQUEST", {
							message:
								"This challenge is not for wallet login. Use the correct sign-in or account action.",
						});
					}

					const walletAddress = normalizeWalletAddress(locked.walletAddress);

					try {
						assertSiweMessageMatchesChallenge({
							message,
							expectedDomain: locked.domain,
							expectedUri: locked.uri,
							expectedNonce: locked.nonce,
							expectedAddress: walletAddress,
							expectedChainId: locked.chainId,
						});
					} catch (error) {
						throw new APIError("UNAUTHORIZED", {
							message:
								error instanceof Error
									? error.message
									: "SIWE message validation failed",
						});
					}

					const valid = await verifyMessage({
						address: walletAddress,
						message,
						signature: signature as `0x${string}`,
					});
					if (!valid) {
						throw new APIError("UNAUTHORIZED", {
							message: "Invalid signature",
						});
					}

					const consumed = await tx
						.update(walletAuthChallenge)
						.set({ consumedAt: new Date() })
						.where(
							and(
								eq(walletAuthChallenge.id, challengeId),
								isNull(walletAuthChallenge.consumedAt),
							),
						)
						.returning({ id: walletAuthChallenge.id });

					if (consumed.length !== 1) {
						throw new APIError("UNAUTHORIZED", {
							message: "Challenge already used",
							code: "CHALLENGE_CONSUMED",
						});
					}

					return {
						walletAddress,
						chainId: locked.chainId,
					};
				});

				let existingUser = await findUserBySiweAccount(
					verifyResult.walletAddress,
					verifyResult.chainId,
				);

				if (!existingUser) {
					const syntheticEmail = walletSyntheticEmail(verifyResult.walletAddress);
					const existingEmail = await ctx.context.internalAdapter.findUserByEmail(
						syntheticEmail,
					);
					if (existingEmail) {
						throw new APIError("CONFLICT", {
							message:
								"Wallet cannot be registered automatically; contact support",
						});
					}

					const created = await ctx.context.internalAdapter.createUser({
						email: syntheticEmail,
						name: verifyResult.walletAddress,
						emailVerified: true,
						image: "",
					});
					if (!created) {
						throw new APIError("INTERNAL_SERVER_ERROR", {
							message: "Failed to create user",
						});
					}

					await db
						.update(user)
						.set({
							primaryWalletAddress: normalizeWalletAddressLower(
								verifyResult.walletAddress,
							),
							onboardingStep: TAPEHOST_WALLET_PROFILE_ONBOARDING_STEP,
						})
						.where(eq(user.id, created.id));

					await ctx.context.internalAdapter.createAccount({
						userId: created.id,
						providerId: TAPEHOST_WALLET_SIWE_PROVIDER_ID,
						accountId: `${verifyResult.walletAddress}:${verifyResult.chainId}`,
					});

					existingUser = await db.query.user.findFirst({
						where: eq(user.id, created.id),
					});
				}

				if (!existingUser) {
					throw new APIError("INTERNAL_SERVER_ERROR", {
						message: "User not found after wallet verification",
					});
				}

				if (existingUser.deactivatedAt) {
					throw new APIError("FORBIDDEN", {
						message: "Account is deactivated",
					});
				}

				const session = await ctx.context.internalAdapter.createSession(
					existingUser.id,
				);
				if (!session) {
					throw new APIError("INTERNAL_SERVER_ERROR", {
						message: "Failed to create session",
					});
				}

				const sessionUser =
					await ctx.context.internalAdapter.findUserById(existingUser.id);
				if (!sessionUser) {
					throw new APIError("INTERNAL_SERVER_ERROR", {
						message: "User not found",
					});
				}

				await setSessionCookie(ctx, {
					session,
					user: sessionUser,
				});

				return ctx.json({
					success: true,
					token: session.token,
					userId: existingUser.id,
					walletAddress: verifyResult.walletAddress,
					chainId: verifyResult.chainId,
				});
			},
		),
		walletLinkChallenge: createAuthEndpoint(
			"/wallet/link/challenge",
			{
				method: "POST",
				body: challengeBodySchema,
				requireRequest: true,
				metadata: { scope: "server" },
			},
			async (ctx) => {
				const session = await getSessionFromCtx(ctx);
				if (!session?.user?.id) {
					throw new APIError("UNAUTHORIZED", {
						message: "Sign in to link a wallet",
					});
				}

				const ip =
					getIp(ctx.request?.headers ?? ctx.headers, ctx.context.options) ?? "";
				if (
					!checkRateLimit(
						`wallet-link-challenge:ip:${ip}`,
						TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_WINDOW_SEC,
						TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_MAX,
					)
				) {
					throw new APIError("TOO_MANY_REQUESTS", {
						message: "Too many link challenge requests",
					});
				}

				const walletAddress = normalizeWalletAddress(ctx.body.walletAddress);
				const chainId = ctx.body.chainId ?? TAPEHOST_WALLET_SIWE_DEFAULT_CHAIN_ID;
				const allowedChains = parseWalletSiweChainIds();
				if (!allowedChains.includes(chainId)) {
					throw new APIError("BAD_REQUEST", {
						message: "Chain ID is not allowed",
					});
				}

				try {
					await assertWalletLinkable({
						userId: session.user.id,
						walletAddress,
						chainId,
					});
				} catch (error) {
					throw new APIError("CONFLICT", {
						message:
							error instanceof Error
								? error.message
								: "Wallet cannot be linked",
					});
				}

				const origin = parseRequestOrigin(ctx.headers?.get("origin"));
				const { domain, uri } = assertOriginAllowed(
					origin,
					resolveAllowedOrigins(ctx),
				);

				const nonce = randomBytes(TAPEHOST_WALLET_SIWE_NONCE_ENTROPY_BYTES).toString(
					"hex",
				);
				const issuedAt = new Date();
				const expiresAt = new Date(
					issuedAt.getTime() + TAPEHOST_WALLET_CHALLENGE_TTL_SEC * 1000,
				);

				const built = buildSiweChallengeMessage({
					domain,
					uri,
					walletAddress,
					chainId,
					nonce,
					issuedAt,
					expirationTime: expiresAt,
					statement: TAPEHOST_WALLET_LINK_SIWE_STATEMENT,
				});

				const challenge = await db
					.insert(walletAuthChallenge)
					.values({
						nonce,
						walletAddress: walletAddress.toLowerCase(),
						chainId,
						domain,
						uri,
						expiresAt,
						requestIp: ip || null,
						purpose: TAPEHOST_WALLET_CHALLENGE_PURPOSE_LINK,
						linkUserId: session.user.id,
					})
					.returning()
					.then((rows) => rows[0]);

				if (!challenge) {
					throw new APIError("INTERNAL_SERVER_ERROR", {
						message: "Failed to create link challenge",
					});
				}

				return ctx.json({
					challengeId: challenge.id,
					message: built.message,
					chainId,
					expiresAt: challenge.expiresAt.toISOString(),
				});
			},
		),
		walletLinkVerify: createAuthEndpoint(
			"/wallet/link/verify",
			{
				method: "POST",
				body: verifyBodySchema,
				requireRequest: true,
				metadata: { scope: "server" },
			},
			async (ctx) => {
				const session = await getSessionFromCtx(ctx);
				if (!session?.user?.id) {
					throw new APIError("UNAUTHORIZED", {
						message: "Sign in to link a wallet",
					});
				}

				const { challengeId, message, signature } = ctx.body;

				const verifyResult = await db.transaction(async (tx) => {
					const [locked] = await tx
						.select()
						.from(walletAuthChallenge)
						.where(
							and(
								eq(walletAuthChallenge.id, challengeId),
								isNull(walletAuthChallenge.consumedAt),
								sql`${walletAuthChallenge.expiresAt} > now()`,
							),
						)
						.for("update");

					if (!locked) {
						throw new APIError("UNAUTHORIZED", {
							message: "Invalid or expired challenge",
							code: "INVALID_CHALLENGE",
						});
					}

					if (
						locked.purpose !== TAPEHOST_WALLET_CHALLENGE_PURPOSE_LINK ||
						locked.linkUserId !== session.user.id
					) {
						throw new APIError("UNAUTHORIZED", {
							message: "Invalid link challenge for this session",
						});
					}

					const walletAddress = normalizeWalletAddress(locked.walletAddress);

					assertSiweMessageMatchesChallenge({
						message,
						expectedDomain: locked.domain,
						expectedUri: locked.uri,
						expectedNonce: locked.nonce,
						expectedAddress: walletAddress,
						expectedChainId: locked.chainId,
					});

					const valid = await verifyMessage({
						address: walletAddress,
						message,
						signature: signature as `0x${string}`,
					});
					if (!valid) {
						throw new APIError("UNAUTHORIZED", {
							message: "Invalid signature",
						});
					}

					const consumed = await tx
						.update(walletAuthChallenge)
						.set({ consumedAt: new Date() })
						.where(
							and(
								eq(walletAuthChallenge.id, challengeId),
								isNull(walletAuthChallenge.consumedAt),
							),
						)
						.returning({ id: walletAuthChallenge.id });

					if (consumed.length !== 1) {
						throw new APIError("UNAUTHORIZED", {
							message: "Challenge already used",
							code: "CHALLENGE_CONSUMED",
						});
					}

					return {
						walletAddress,
						chainId: locked.chainId,
					};
				});

				try {
					await assertWalletLinkable({
						userId: session.user.id,
						walletAddress: verifyResult.walletAddress,
						chainId: verifyResult.chainId,
					});
				} catch (error) {
					throw new APIError("CONFLICT", {
						message:
							error instanceof Error
								? error.message
								: "Wallet cannot be linked",
					});
				}

				await ctx.context.internalAdapter.createAccount({
					userId: session.user.id,
					providerId: TAPEHOST_WALLET_SIWE_PROVIDER_ID,
					accountId: siweAccountId(
						verifyResult.walletAddress,
						verifyResult.chainId,
					),
				});

				await db
					.update(user)
					.set({
						primaryWalletAddress: normalizeWalletAddressLower(
							verifyResult.walletAddress,
						),
					})
					.where(eq(user.id, session.user.id));

				const membership = await db.query.member.findFirst({
					where: eq(member.userId, session.user.id),
					columns: { organizationId: true, role: true },
				});
				const dbUser = await db.query.user.findFirst({
					where: eq(user.id, session.user.id),
					columns: { email: true, primaryWalletAddress: true },
				});
				if (membership) {
					await createAuditLog({
						organizationId: membership.organizationId,
						userId: session.user.id,
						userEmail: auditUserEmailLabel({
							email: dbUser?.email ?? session.user.email,
							primaryWalletAddress: dbUser?.primaryWalletAddress,
						}),
						userRole: membership.role,
						action: "update",
						resourceType: "user",
						resourceId: session.user.id,
						metadata: {
							walletLinked: verifyResult.walletAddress,
							chainId: verifyResult.chainId,
						},
					});
				}

				return ctx.json({
					success: true,
					userId: session.user.id,
					walletAddress: verifyResult.walletAddress,
					chainId: verifyResult.chainId,
				});
			},
		),
		walletDeleteChallenge: createAuthEndpoint(
			"/wallet/delete/challenge",
			{
				method: "POST",
				body: challengeBodySchema,
				requireRequest: true,
				metadata: { scope: "server" },
			},
			async (ctx) => {
				const session = await getSessionFromCtx(ctx);
				if (!session?.user?.id) {
					throw new APIError("UNAUTHORIZED", {
						message: "Sign in to delete your account",
					});
				}

				try {
					await assertSelfServiceAccountDeletionAllowed({
						user: { id: session.user.id },
						session: {
							impersonatedBy: (
								session.session as { impersonatedBy?: string }
							).impersonatedBy,
						},
					});
				} catch (error) {
					throw new APIError("FORBIDDEN", {
						message:
							error instanceof Error
								? error.message
								: "Account cannot be deleted",
					});
				}

				const dbUser = await db.query.user.findFirst({
					where: eq(user.id, session.user.id),
					columns: { primaryWalletAddress: true },
				});
				const primary = dbUser?.primaryWalletAddress;
				if (!primary) {
					throw new APIError("BAD_REQUEST", {
						message:
							"Link a wallet to your account, or add a contact email to delete via email confirmation.",
					});
				}

				const walletAddress = normalizeWalletAddress(ctx.body.walletAddress);
				if (walletAddress.toLowerCase() !== primary.toLowerCase()) {
					throw new APIError("BAD_REQUEST", {
						message: "Sign with the wallet linked to this account",
					});
				}

				const ip =
					getIp(ctx.request?.headers ?? ctx.headers, ctx.context.options) ?? "";
				if (
					!checkRateLimit(
						`wallet-delete-challenge:ip:${ip}`,
						TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_WINDOW_SEC,
						TAPEHOST_WALLET_AUTH_NONCE_RATE_LIMIT_MAX,
					)
				) {
					throw new APIError("TOO_MANY_REQUESTS", {
						message: "Too many deletion challenge requests",
					});
				}

				const chainId = ctx.body.chainId ?? TAPEHOST_WALLET_SIWE_DEFAULT_CHAIN_ID;
				const allowedChains = parseWalletSiweChainIds();
				if (!allowedChains.includes(chainId)) {
					throw new APIError("BAD_REQUEST", {
						message: "Chain ID is not allowed",
					});
				}

				const origin = parseRequestOrigin(ctx.headers?.get("origin"));
				const { domain, uri } = assertOriginAllowed(
					origin,
					resolveAllowedOrigins(ctx),
				);

				const nonce = randomBytes(TAPEHOST_WALLET_SIWE_NONCE_ENTROPY_BYTES).toString(
					"hex",
				);
				const issuedAt = new Date();
				const expiresAt = new Date(
					issuedAt.getTime() + TAPEHOST_WALLET_CHALLENGE_TTL_SEC * 1000,
				);

				const built = buildSiweChallengeMessage({
					domain,
					uri,
					walletAddress,
					chainId,
					nonce,
					issuedAt,
					expirationTime: expiresAt,
					statement: TAPEHOST_WALLET_DELETE_SIWE_STATEMENT,
				});

				const challenge = await db
					.insert(walletAuthChallenge)
					.values({
						nonce,
						walletAddress: walletAddress.toLowerCase(),
						chainId,
						domain,
						uri,
						expiresAt,
						requestIp: ip || null,
						purpose: TAPEHOST_WALLET_CHALLENGE_PURPOSE_DELETE,
						linkUserId: session.user.id,
					})
					.returning()
					.then((rows) => rows[0]);

				if (!challenge) {
					throw new APIError("INTERNAL_SERVER_ERROR", {
						message: "Failed to create deletion challenge",
					});
				}

				return ctx.json({
					challengeId: challenge.id,
					message: built.message,
					chainId,
					expiresAt: challenge.expiresAt.toISOString(),
				});
			},
		),
		walletDeleteVerify: createAuthEndpoint(
			"/wallet/delete/verify",
			{
				method: "POST",
				body: verifyBodySchema,
				requireRequest: true,
				metadata: { scope: "server" },
			},
			async (ctx) => {
				const session = await getSessionFromCtx(ctx);
				if (!session?.user?.id) {
					throw new APIError("UNAUTHORIZED", {
						message: "Sign in to delete your account",
					});
				}

				try {
					await assertSelfServiceAccountDeletionAllowed({
						user: { id: session.user.id },
						session: {
							impersonatedBy: (
								session.session as { impersonatedBy?: string }
							).impersonatedBy,
						},
					});
				} catch (error) {
					throw new APIError("FORBIDDEN", {
						message:
							error instanceof Error
								? error.message
								: "Account cannot be deleted",
					});
				}

				const { challengeId, message, signature } = ctx.body;

				const verifyResult = await db.transaction(async (tx) => {
					const [locked] = await tx
						.select()
						.from(walletAuthChallenge)
						.where(
							and(
								eq(walletAuthChallenge.id, challengeId),
								isNull(walletAuthChallenge.consumedAt),
								sql`${walletAuthChallenge.expiresAt} > now()`,
							),
						)
						.for("update");

					if (!locked) {
						throw new APIError("UNAUTHORIZED", {
							message: "Invalid or expired challenge",
							code: "INVALID_CHALLENGE",
						});
					}

					if (
						locked.purpose !== TAPEHOST_WALLET_CHALLENGE_PURPOSE_DELETE ||
						locked.linkUserId !== session.user.id
					) {
						throw new APIError("UNAUTHORIZED", {
							message: "Invalid deletion challenge for this session",
						});
					}

					const walletAddress = normalizeWalletAddress(locked.walletAddress);

					assertSiweMessageMatchesChallenge({
						message,
						expectedDomain: locked.domain,
						expectedUri: locked.uri,
						expectedNonce: locked.nonce,
						expectedAddress: walletAddress,
						expectedChainId: locked.chainId,
					});

					const valid = await verifyMessage({
						address: walletAddress,
						message,
						signature: signature as `0x${string}`,
					});
					if (!valid) {
						throw new APIError("UNAUTHORIZED", {
							message: "Invalid signature",
						});
					}

					const consumed = await tx
						.update(walletAuthChallenge)
						.set({ consumedAt: new Date() })
						.where(
							and(
								eq(walletAuthChallenge.id, challengeId),
								isNull(walletAuthChallenge.consumedAt),
							),
						)
						.returning({ id: walletAuthChallenge.id });

					if (consumed.length !== 1) {
						throw new APIError("UNAUTHORIZED", {
							message: "Challenge already used",
							code: "CHALLENGE_CONSUMED",
						});
					}

					return {
						walletAddress,
						chainId: locked.chainId,
					};
				});

				const membership = await db.query.member.findFirst({
					where: eq(member.userId, session.user.id),
					columns: { organizationId: true, role: true },
				});
				const dbUser = await db.query.user.findFirst({
					where: eq(user.id, session.user.id),
					columns: { email: true, primaryWalletAddress: true },
				});
				if (membership) {
					await createAuditLog({
						organizationId: membership.organizationId,
						userId: session.user.id,
						userEmail: auditUserEmailLabel({
							email: dbUser?.email ?? session.user.email,
							primaryWalletAddress: dbUser?.primaryWalletAddress,
						}),
						userRole: membership.role,
						action: "delete",
						resourceType: "user",
						resourceId: session.user.id,
						metadata: {
							selfService: true,
							walletConfirmed: verifyResult.walletAddress,
							chainId: verifyResult.chainId,
						},
					});
				}

				const startedAt = new Date();
				await deleteAccount(session.user.id, session.user.id, {
					requestedAt: startedAt,
				});

				return ctx.json({ success: true });
			},
		),
	},
});