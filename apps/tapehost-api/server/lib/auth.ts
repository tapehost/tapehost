import type { IncomingMessage } from "node:http";
import { apiKey } from "@better-auth/api-key";
import { passkey } from "@better-auth/passkey";
import { scim } from "@better-auth/scim";
import { sso } from "@better-auth/sso";
import * as bcrypt from "bcrypt";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { admin, emailOTP, organization, twoFactor } from "better-auth/plugins";
import { and, desc, eq } from "drizzle-orm";
import {
  ACCOUNT_DEACTIVATED_MESSAGE,
  getRootAdminIds,
  IS_CLOUD,
} from "../constants";
import { IS_SERVERLESS } from "../runtime/serverless";
import { db } from "../db";
import * as schema from "../db/schema";
import {
  getTrustedOrigins,
  getTrustedProviders,
  getUserByToken,
} from "../services/admin";
import { createAuditLog } from "../services/proprietary/audit-log";
import {
  auditUserEmailLabel,
  isDeliverableUserEmail,
} from "./wallet-auth/user-contact";
import { resolveOrganizationIdForApiKey } from "./cli-api-key-org";
import { resolveOrganizationDefaultRole } from "../services/proprietary/license-key";
import {
  getWebServerSettings,
  updateWebServerSettings,
} from "../services/web-server-settings";
import {
  isWeakNewPassword,
  STRONG_PASSWORD_MESSAGE,
} from "../utils/password-validation";
import { getHubSpotUTK, submitToHubSpot } from "../utils/tracking/hubspot";
import { captureEvent, getPostHogSessionId } from "../utils/tracking/posthog";
import {
  sendAuthOtpEmail,
  sendEmail,
  sendVerificationEmail,
} from "../verification/send-verification-email";
import { isAuthEmailDeliveryConfigured } from "./auth-email-delivery";
import {
  isBetterAuthEmailOtpPath,
  isBetterAuthPasswordEmailPath,
} from "./auth-password-paths";
import {
  buildBetterAuthSocialProviders,
  resolveGithubOAuthCredentials,
  resolveGoogleOAuthCredentials,
} from "./auth-social-credentials";
import { getPublicIpWithFallback } from "../wss/utils";
import { ac, adminRole, memberRole, ownerRole } from "./access-control";
import { betterAuthSecret } from "./auth-secret";
import {
  isWalletFirstProductLane,
  TAPEHOST_WALLET_AUTH_ENABLED,
} from "../constants/wallet-auth";
import { tapehostWalletAuthPlugin } from "./wallet-auth/plugin";
import {
  notifyOwnerInvitationAccepted,
  notifyOwnerInvitationDeclined,
} from "@tapehost/server/lib/organization-owner-notify";
import { onOrganizationMemberCreated } from "./organization-member-joined";

const withLocalDevOrigins = (origins: string[]) => {
  const merged = [...origins];
  if (process.env.BETTER_AUTH_URL) {
    try {
      merged.push(new URL(process.env.BETTER_AUTH_URL).origin);
    } catch {
      // ignore malformed BETTER_AUTH_URL
    }
  }
  const publicUrl = process.env.TAPEHOST_PUBLIC_URL?.trim();
  if (publicUrl) {
    try {
      merged.push(new URL(publicUrl).origin);
    } catch {
      // ignore malformed TAPEHOST_PUBLIC_URL
    }
  }
  if (IS_SERVERLESS || process.env.NODE_ENV === "development") {
    merged.push(
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "https://dev.tapehost.cloud",
    );
  }
  return [...new Set(merged)];
};

const resolveTrustedOrigins = async () => {
  try {
    if (IS_CLOUD) {
      return withLocalDevOrigins(await getTrustedOrigins());
    }
    const [trustedOrigins, settings] = await Promise.all([
      getTrustedOrigins(),
      getWebServerSettings(),
    ]);

    if (!settings) return withLocalDevOrigins(trustedOrigins);

    const devOrigins =
      process.env.NODE_ENV === "development"
        ? ["http://localhost:3000", "https://dev.tapehost.cloud"]
        : [];
    return withLocalDevOrigins([
      ...(settings?.serverIp ? [`http://${settings?.serverIp}:3000`] : []),
      ...(settings?.host ? [`https://${settings?.host}`] : []),
      ...devOrigins,
      ...trustedOrigins,
    ]);
  } catch (error) {
    console.error("Failed to resolve trusted origins:", error);
    return withLocalDevOrigins([]);
  }
};

const rewriteToCanonicalOrigin = async (url: string): Promise<string> => {
  try {
    const configured = process.env.BETTER_AUTH_URL;
    let origin: string | null = configured ?? null;
    if (!origin) {
      const settings = await getWebServerSettings();
      origin = settings?.host
        ? `${settings.https ? "https" : "http"}://${settings.host}`
        : settings?.serverIp
          ? `http://${settings.serverIp}:3000`
          : null;
    }
    if (!origin) return url;
    const target = new URL(url);
    const canonical = new URL(origin);
    target.protocol = canonical.protocol;
    target.host = canonical.host;
    return target.toString();
  } catch {
    return url;
  }
};

const recordSessionActivity = async (session: {
  userId: string;
  impersonatedBy?: string | null;
}) => {
  if (session.impersonatedBy) return;
  try {
    await db
      .update(schema.user)
      .set({ lastSessionAt: new Date() })
      .where(eq(schema.user.id, session.userId));
  } catch (error) {
    console.error("Failed to record session activity:", error);
  }
};

const WALLET_FIRST_LANE = isWalletFirstProductLane();

const createBetterAuth = () =>
  betterAuth({
    ...(process.env.BETTER_AUTH_URL
      ? { baseURL: process.env.BETTER_AUTH_URL }
      : {}),
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: schema,
    }),
    disabledPaths: [
      "/sso/register",
      "/organization/create",
      "/organization/update",
      "/organization/delete",
      "/organization/update-member-role",
      "/organization/invite-member",
      "/api-key/create",
      "/api-key/update",
      "/scim/generate-token",
      "/scim/list-provider-connections",
      "/scim/get-provider-connection",
      "/scim/delete-provider-connection",
      ...(!IS_CLOUD ? ["/verify-email"] : []),
    ],
    secret: betterAuthSecret,
    onAPIError: {
      errorURL: "/",
    },
    ...(process.env.NODE_ENV === "development" || !IS_CLOUD
      ? {
          advanced: {
            useSecureCookies: false,
            defaultCookieAttributes: {
              sameSite: "lax",
              secure: false,
              httpOnly: true,
              path: "/",
            },
          },
        }
      : {
          advanced: {
            ipAddress: {
              // Traefik rewrites X-Forwarded-For to the Swarm ingress IP; Cloudflare's header survives.
              ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"],
            },
          },
        }),

    account: {
      accountLinking: {
        enabled: true,
        async trustedProviders() {
          const fromDb = await getTrustedProviders();
          return ["github", "google", ...fromDb];
        },
        allowDifferentEmails: true,
      },
    },
    appName: "Tapehost",
    socialProviders: buildBetterAuthSocialProviders(),
    logger: {
      disabled: process.env.NODE_ENV === "production",
    },
    trustedOrigins: resolveTrustedOrigins,
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        ctx.context.trustedOrigins = [
          ...(ctx.context.baseURL ? [new URL(ctx.context.baseURL).origin] : []),
          ...(await resolveTrustedOrigins()),
        ].filter(Boolean);

        if (ctx.path === "/admin/remove-user") {
          throw new APIError("FORBIDDEN", {
            message: "Use the account deletion flow to remove users",
          });
        }

        if (ctx.path === "/admin/impersonate-user") {
          const targetUserId = (ctx.body as { userId?: string } | undefined)
            ?.userId;
          const target = targetUserId
            ? await db.query.user.findFirst({
                where: eq(schema.user.id, targetUserId),
                columns: { allowImpersonation: true },
              })
            : undefined;
          if (!target?.allowImpersonation) {
            throw new APIError("FORBIDDEN", {
              message: "This user has not allowed impersonation",
            });
          }
        }

        if (ctx.path === "/two-factor/enable") {
          const session = await getSessionFromCtx(ctx);
          if (session && !session.user.twoFactorEnabled) {
            await db
              .update(schema.twoFactor)
              .set({ verified: false })
              .where(
                and(
                  eq(schema.twoFactor.userId, session.user.id),
                  eq(schema.twoFactor.verified, true),
                ),
              );
          }
        }

        if (ctx.path.startsWith("/sign-in/social")) {
          const provider = (ctx.body as { provider?: string } | undefined)
            ?.provider;
          if (provider === "github" && !resolveGithubOAuthCredentials()) {
            throw new APIError("BAD_REQUEST", {
              message:
                "GitHub sign-in is not configured. Set GITHUB_CLIENT_ID or TAPEHOST_GITHUB_CLIENT_ID on tapehost-api.",
            });
          }
          if (provider === "google" && !resolveGoogleOAuthCredentials()) {
            throw new APIError("BAD_REQUEST", {
              message:
                "Google sign-in is not configured. Set GOOGLE_CLIENT_ID on tapehost-api.",
            });
          }
        }

        const isBlockedAuthPath =
          isBetterAuthPasswordEmailPath(ctx.path) ||
          isBetterAuthEmailOtpPath(ctx.path) ||
          ctx.path.startsWith("/sign-in/social") ||
          ctx.path.startsWith("/sign-in/passkey") ||
          ctx.path.startsWith("/passkey/verify-authentication") ||
          ctx.path.startsWith("/passkey/generate-authenticate-options");

        if (!IS_CLOUD && isBlockedAuthPath) {
          const settings = await getWebServerSettings();
          if (settings?.enforceSSO) {
            throw new APIError("FORBIDDEN", {
              message:
                "SSO is enforced. Direct password, social, and passkey sign-in are disabled.",
            });
          }
        }

        if (WALLET_FIRST_LANE) {
          const disabledCredentialPath = isBetterAuthPasswordEmailPath(
            ctx.path,
          );

          const allowScimOrInvitation =
            ctx.path.includes("/scim") ||
            ctx.request?.headers?.get("x-tapehost-token");

          if (disabledCredentialPath && !allowScimOrInvitation) {
            throw new APIError("FORBIDDEN", {
              message:
                "Email and password sign-in is disabled. Use email code, wallet, Google, GitHub, passkey, or enterprise SSO where configured.",
            });
          }
        }

        if (isWeakNewPassword(ctx.path, ctx.body)) {
          throw new APIError("BAD_REQUEST", {
            message: STRONG_PASSWORD_MESSAGE,
          });
        }
      }),
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendOnSignIn: true,
      sendVerificationEmail: async ({ user, url }) => {
        if (!IS_CLOUD || !isDeliverableUserEmail(user.email)) return;
        const verificationUrl = await rewriteToCanonicalOrigin(url);
        if (
          process.env.NODE_ENV === "development" &&
          !isAuthEmailDeliveryConfigured()
        ) {
          console.warn(
            `[dev] Skipping verification email (set RESEND_API_KEY or SMTP). Link: ${verificationUrl}`,
          );
          return;
        }
        await sendVerificationEmail({
          userName: user.name || "User",
          email: user.email,
          verificationUrl,
        });
      },
    },
    emailAndPassword: {
      enabled: !WALLET_FIRST_LANE,
      autoSignIn: !IS_CLOUD,
      requireEmailVerification:
        IS_CLOUD && process.env.NODE_ENV === "production",
      password: {
        async hash(password) {
          return bcrypt.hashSync(password, 10);
        },
        async verify({ hash, password }) {
          return bcrypt.compareSync(password, hash);
        },
      },
      sendResetPassword: async ({ user, url }) => {
        if (!isDeliverableUserEmail(user.email)) return;
        const safeUrl = await rewriteToCanonicalOrigin(url);
        await sendEmail({
          email: user.email,
          subject: "Reset your password",
          text: `
				<p>Click the link to reset your password: <a href="${safeUrl}">Reset Password</a></p>
				`,
        });
      },
    },
    databaseHooks: {
      member: {
        create: {
          after: async (createdMember) => {
            void onOrganizationMemberCreated({
              id: createdMember.id,
              userId: createdMember.userId,
              organizationId: createdMember.organizationId,
              role: createdMember.role,
            });
          },
        },
      },
      user: {
        create: {
          before: async (_user, context) => {
            if (context?.path.includes("/scim")) {
              return { data: { emailVerified: true } };
            }
            if (!IS_CLOUD) {
              const xTapehostToken =
                context?.request?.headers?.get("x-tapehost-token");
              if (xTapehostToken) {
                let invitation: Awaited<ReturnType<typeof getUserByToken>>;
                try {
                  invitation = await getUserByToken(xTapehostToken);
                } catch {
                  throw new APIError("BAD_REQUEST", {
                    message: "Invalid invitation token",
                  });
                }
                if (invitation.isExpired) {
                  throw new APIError("BAD_REQUEST", {
                    message: "Invitation has expired",
                  });
                }
                if (invitation.status !== "pending") {
                  throw new APIError("BAD_REQUEST", {
                    message: "Invitation has already been used",
                  });
                }
                if (
                  _user.email.toLowerCase().trim() !==
                  invitation.email.toLowerCase().trim()
                ) {
                  throw new APIError("BAD_REQUEST", {
                    message: "Email does not match invitation",
                  });
                }
              } else {
                const isSSORequest = context?.path.includes("/sso");
                if (isSSORequest) {
                  return;
                }
                const isAdminPresent = await db.query.member.findFirst({
                  where: eq(schema.member.role, "owner"),
                });
                if (isAdminPresent) {
                  throw new APIError("BAD_REQUEST", {
                    message: "Admin is already created",
                  });
                }
              }
            }
          },
          after: async (user, context) => {
            const isSSORequest = context?.path.includes("/sso");
            const isSCIMRequest = context?.path.includes("/scim");
            const isAdminPresent = await db.query.member.findFirst({
              where: eq(schema.member.role, "owner"),
            });

            if (!IS_CLOUD && !isAdminPresent) {
              await updateWebServerSettings({
                serverIp: await getPublicIpWithFallback(),
              });
            }

            if (IS_CLOUD && isDeliverableUserEmail(user.email)) {
              try {
                const hutk = getHubSpotUTK(
                  context?.request?.headers?.get("cookie") || undefined,
                );
                // Cast to include additional fields
                const userWithFields = user as typeof user & {
                  lastName?: string;
                };
                const hubspotSuccess = await submitToHubSpot(
                  {
                    email: user.email,
                    firstName: user.name || "", // name is mapped to firstName column
                    lastName: userWithFields.lastName || "",
                  },
                  hutk,
                );
                if (!hubspotSuccess) {
                  console.error("Failed to submit to HubSpot");
                }
              } catch (error) {
                console.error("Error submitting to HubSpot", error);
              }
            }

            if (isSCIMRequest) {
              const membership = await db.query.member.findFirst({
                where: eq(schema.member.userId, user.id),
              });
              if (membership) {
                const defaultRole = await resolveOrganizationDefaultRole(
                  membership.organizationId,
                );
                if (defaultRole !== membership.role) {
                  await db
                    .update(schema.member)
                    .set({ role: defaultRole })
                    .where(eq(schema.member.id, membership.id));
                }
              }
              return;
            }

            const inviteToken =
              context?.request?.headers?.get("x-tapehost-token");
            const shouldBootstrapOrg =
              !isSSORequest && !inviteToken && (IS_CLOUD || !isAdminPresent);

            if (shouldBootstrapOrg) {
              const defaultOrgName =
                user.name?.trim() ||
                user.email?.split("@")[0]?.trim() ||
                "Personal";
              const createdOrganization = await db.transaction(async (tx) => {
                const organization = await tx
                  .insert(schema.organization)
                  .values({
                    name: defaultOrgName,
                    ownerId: user.id,
                    createdAt: new Date(),
                  })
                  .returning()
                  .then((res) => res[0]);

                await tx.insert(schema.member).values({
                  userId: user.id,
                  organizationId: organization?.id || "",
                  role: "owner",
                  createdAt: new Date(),
                  isDefault: true,
                });

                return organization;
              });

              if (IS_CLOUD) {
                void captureEvent({
                  distinctId: user.id,
                  event: "user_signed_up",
                  organizationId: createdOrganization?.id,
                  sessionId: getPostHogSessionId(context?.request?.headers),
                  properties: {
                    method: context?.path,
                    $set: { email: user.email, name: user.name },
                    $set_once: { signed_up_at: new Date().toISOString() },
                  },
                });
              }
            } else if (IS_CLOUD) {
              void captureEvent({
                distinctId: user.id,
                event: "user_signed_up",
                sessionId: getPostHogSessionId(context?.request?.headers),
                properties: {
                  method: context?.path,
                  $set: { email: user.email, name: user.name },
                  $set_once: { signed_up_at: new Date().toISOString() },
                },
              });
            }

            if (isSSORequest) {
              const providerId = context?.params?.providerId;
              if (!providerId) {
                throw new APIError("BAD_REQUEST", {
                  message: "Provider ID is required",
                });
              }
              const provider = await db.query.ssoProvider.findFirst({
                where: eq(schema.ssoProvider.providerId, providerId),
              });

              if (!provider) {
                throw new APIError("BAD_REQUEST", {
                  message: "Provider not found",
                });
              }
              const defaultRole = provider.organizationId
                ? await resolveOrganizationDefaultRole(provider.organizationId)
                : "member";
              await db.insert(schema.member).values({
                userId: user.id,
                organizationId: provider?.organizationId || "",
                role: defaultRole,
                createdAt: new Date(),
                isDefault: true,
              });
            }
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            if (IS_CLOUD) {
              const dbUser = await db.query.user.findFirst({
                where: eq(schema.user.id, session.userId),
                columns: { deactivatedAt: true },
              });
              if (dbUser?.deactivatedAt) {
                throw new APIError("FORBIDDEN", {
                  message: ACCOUNT_DEACTIVATED_MESSAGE,
                  code: "ACCOUNT_DEACTIVATED",
                });
              }
              await recordSessionActivity(session);
            }
            const member = await db.query.member.findFirst({
              where: eq(schema.member.userId, session.userId),
              orderBy: [
                desc(schema.member.isDefault),
                desc(schema.member.createdAt),
              ],
              with: {
                organization: true,
              },
            });

            return {
              data: {
                ...session,
                activeOrganizationId: member?.organization.id,
              },
            };
          },
          after: async (session) => {
            const orgId = (
              session as typeof session & { activeOrganizationId?: string }
            ).activeOrganizationId;
            if (!orgId) return;
            const memberRecord = await db.query.member.findFirst({
              where: and(
                eq(schema.member.userId, session.userId),
                eq(schema.member.organizationId, orgId),
              ),
              with: { user: true },
            });
            if (!memberRecord) return;
            await createAuditLog({
              organizationId: orgId,
              userId: session.userId,
              userEmail: auditUserEmailLabel({
                email: memberRecord.user.email,
                primaryWalletAddress: memberRecord.user.primaryWalletAddress,
              }),
              userRole: memberRecord.role,
              action: "login",
              resourceType: "session",
            });
          },
        },
        update: {
          after: async (session) => {
            // Session rows can be deleted without hooks (revoke, password change), so record activity while they are used.
            if (IS_CLOUD && session) await recordSessionActivity(session);
          },
        },
        delete: {
          after: async (session) => {
            const orgId = (
              session as typeof session & { activeOrganizationId?: string }
            ).activeOrganizationId;
            if (!orgId) return;
            const memberRecord = await db.query.member.findFirst({
              where: and(
                eq(schema.member.userId, session.userId),
                eq(schema.member.organizationId, orgId),
              ),
              with: { user: true },
            });
            if (!memberRecord) return;
            await createAuditLog({
              organizationId: orgId,
              userId: session.userId,
              userEmail: auditUserEmailLabel({
                email: memberRecord.user.email,
                primaryWalletAddress: memberRecord.user.primaryWalletAddress,
              }),
              userRole: memberRecord.role,
              action: "logout",
              resourceType: "session",
            });
          },
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 3,
      updateAge: 60 * 60 * 24,
    },
    user: {
      modelName: "user",
      fields: {
        name: "firstName", // Map better-auth's default 'name' field to 'firstName' column
      },
      additionalFields: {
        role: {
          type: "string",
          // required: true,
          input: false,
        },
        ownerId: {
          type: "string",
          // required: true,
          input: false,
        },
        allowImpersonation: {
          fieldName: "allowImpersonation",
          type: "boolean",
          defaultValue: false,
        },
        lastName: {
          type: "string",
          required: false,
          input: true,
          defaultValue: "",
        },
        enableEnterpriseFeatures: {
          type: "boolean",
          required: false,
          input: false,
        },
        isValidEnterpriseLicense: {
          type: "boolean",
          required: false,
          input: false,
        },
      },
    },
    plugins: [
      ...(TAPEHOST_WALLET_AUTH_ENABLED ? [tapehostWalletAuthPlugin()] : []),
      emailOTP({
        overrideDefaultEmailVerification: true,
        resendStrategy: "reuse",
        async sendVerificationOTP({ email, otp, type }) {
          if (!isDeliverableUserEmail(email)) {
            throw new APIError("BAD_REQUEST", {
              message: "Enter a valid email address.",
            });
          }
          if (
            process.env.NODE_ENV === "development" &&
            !isAuthEmailDeliveryConfigured()
          ) {
            console.warn(
              `[dev] Email OTP (${type}) for ${email}: ${otp} (set RESEND_API_KEY or SMTP to send mail)`,
            );
            return;
          }
          void sendAuthOtpEmail({ email, otp, purpose: type }).catch(
            (error) => {
              console.error("Failed to send auth OTP email:", error);
            },
          );
        },
      }),
      apiKey({
        enableMetadata: true,
        references: "user",
      }),
      sso({ trustEmailVerified: true }),
      scim({
        beforeSCIMTokenGenerated: async ({ user }) => {
          const dbUser = await db.query.user.findFirst({
            where: eq(schema.user.id, user.id),
            columns: { enableEnterpriseFeatures: true },
          });

          if (!dbUser?.enableEnterpriseFeatures) {
            throw new APIError("FORBIDDEN", {
              message: "SCIM provisioning requires an enterprise license",
            });
          }
        },
      }),
      twoFactor(),
      passkey(),
      organization({
        ac,
        roles: {
          owner: ownerRole,
          admin: adminRole,
          member: memberRole,
        },
        dynamicAccessControl: {
          enabled: true,
          maximumRolesPerOrganization: 10,
        },
        organizationHooks: {
          afterAcceptInvitation: async ({ member, user, organization }) => {
            void notifyOwnerInvitationAccepted({
              organizationId: organization.id,
              memberUserId: user.id,
              memberRole: member.role,
            });
          },
          afterRejectInvitation: async ({ invitation, user, organization }) => {
            void notifyOwnerInvitationDeclined({
              organizationId: organization.id,
              invitationEmail: invitation.email,
              declinedByUser: {
                name: user.name,
                email: user.email,
              },
            });
          },
        },
      }),
      admin(
        IS_CLOUD
          ? {
              adminUserIds: getRootAdminIds(),
              roles: {},
            }
          : { adminRoles: [] },
      ),
    ],
  });

const globalForAuth = globalThis as unknown as {
  betterAuthInstance?: ReturnType<typeof createBetterAuth>;
};

if (!globalForAuth.betterAuthInstance) {
  globalForAuth.betterAuthInstance = createBetterAuth();
}

const { handler, api } = globalForAuth.betterAuthInstance;

const _auth = {
  handler,
  createApiKey: api.createApiKey,
  registerSSOProvider: api.registerSSOProvider,
  updateSSOProvider: api.updateSSOProvider,
  generateSCIMToken: api.generateSCIMToken,
  listSCIMProviderConnections: api.listSCIMProviderConnections,
  deleteSCIMProviderConnection: api.deleteSCIMProviderConnection,
};

export type AuthType = typeof _auth;
export const auth: AuthType = _auth;

// The OpenAPI handler and the tRPC context both validate the same request;
// without this an API key's usage counters would be consumed twice per call.
const validatedRequests = new WeakMap<
  IncomingMessage,
  ReturnType<typeof resolveRequest>
>();

export const validateRequest = (request: IncomingMessage) => {
  let result = validatedRequests.get(request);
  if (!result) {
    result = resolveRequest(request);
    validatedRequests.set(request, result);
  }
  return result;
};

const pickActiveMembership = async (
  userId: string,
  preferredOrganizationId?: string,
) => {
  if (preferredOrganizationId) {
    const preferred = await db.query.member.findFirst({
      where: and(
        eq(schema.member.userId, userId),
        eq(schema.member.organizationId, preferredOrganizationId),
      ),
      with: {
        organization: true,
        user: true,
      },
    });
    if (preferred && !preferred.user.deactivatedAt) {
      return preferred;
    }
  }

  return await db.query.member.findFirst({
    where: eq(schema.member.userId, userId),
    orderBy: [desc(schema.member.isDefault), desc(schema.member.createdAt)],
    with: {
      organization: true,
      user: true,
    },
  });
};

const resolveRequest = async (request: IncomingMessage) => {
  const apiKey = request.headers["x-api-key"] as string;
  if (apiKey) {
    try {
      const { valid, key, error } = await api.verifyApiKey({
        body: {
          key: apiKey,
        },
      });

      if (error?.code === "RATE_LIMITED" || error?.code === "USAGE_EXCEEDED") {
        const tryAgainIn = (error as { details?: { tryAgainIn?: number } })
          .details?.tryAgainIn;
        return {
          session: null,
          user: null,
          rateLimited: {
            retryAfterSeconds: tryAgainIn ? Math.ceil(tryAgainIn / 1000) : null,
          },
        };
      }

      if (error) {
        throw new Error(error.message?.toString() || "Error verifying API key");
      }
      if (!valid || !key) {
        return {
          session: null,
          user: null,
        };
      }

      const apiKeyRecord = await db.query.apikey.findFirst({
        where: eq(schema.apikey.id, key.id),
        with: {
          user: true,
        },
      });

      if (!apiKeyRecord || apiKeyRecord.user.deactivatedAt) {
        return {
          session: null,
          user: null,
        };
      }

      const userFromDb = apiKeyRecord.user as typeof apiKeyRecord.user & {
        firstName: string;
        lastName: string;
      };

      const organizationId = await resolveOrganizationIdForApiKey(
        request,
        apiKeyRecord.user.id,
        apiKeyRecord,
      );

      if (!organizationId) {
        return {
          session: null,
          user: null,
        };
      }

      const member = await db.query.member.findFirst({
        where: and(
          eq(schema.member.userId, apiKeyRecord.user.id),
          eq(schema.member.organizationId, organizationId),
        ),
        with: {
          organization: true,
        },
      });

      if (!member) {
        return {
          session: null,
          user: null,
        };
      }

      const mockSession = {
        session: {
          userId: apiKeyRecord.user.id,
          activeOrganizationId: organizationId || "",
        },
        user: {
          id: userFromDb.id,
          name: userFromDb.firstName, // Map firstName back to name for better-auth
          email: userFromDb.email,
          primaryWalletAddress: userFromDb.primaryWalletAddress,
          emailVerified: userFromDb.emailVerified,
          image: userFromDb.image,
          createdAt: userFromDb.createdAt,
          updatedAt: userFromDb.updatedAt,
          twoFactorEnabled: userFromDb.twoFactorEnabled,
          role: member?.role || "member",
          ownerId: member?.organization.ownerId || apiKeyRecord.user.id,
          enableEnterpriseFeatures: userFromDb.enableEnterpriseFeatures,
          isValidEnterpriseLicense: userFromDb.isValidEnterpriseLicense,
        },
      };

      return mockSession;
    } catch (error) {
      console.error("Error verifying API key", error);
      return {
        session: null,
        user: null,
      };
    }
  }

  // If no API key, proceed with normal session validation
  const session = await api.getSession({
    headers: new Headers({
      cookie: request.headers.cookie || "",
    }),
  });

  if (!session?.session || !session.user) {
    return {
      session: null,
      user: null,
    };
  }

  if (session?.user) {
    const preferredOrgId = session.session.activeOrganizationId?.trim();
    const member = await pickActiveMembership(
      session.user.id,
      preferredOrgId || undefined,
    );

    if (!member || member.user.deactivatedAt) {
      return {
        session: null,
        user: null,
      };
    }

    if (preferredOrgId !== member.organizationId) {
      await db
        .update(schema.session)
        .set({ activeOrganizationId: member.organizationId })
        .where(eq(schema.session.id, session.session.id));
    }

    session.user.role = member.role;
    (
      session.user as typeof session.user & {
        primaryWalletAddress?: string | null;
      }
    ).primaryWalletAddress = member.user.primaryWalletAddress ?? null;
    session.user.enableEnterpriseFeatures =
      member.user.enableEnterpriseFeatures || false;
    session.user.isValidEnterpriseLicense =
      member.user.isValidEnterpriseLicense || false;
    session.session.activeOrganizationId = member.organization.id;
    session.user.ownerId = member.organization.ownerId;
  }

  return session;
};
