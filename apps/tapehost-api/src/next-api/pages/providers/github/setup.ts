import {
	createGithub,
	deriveGithubApiUrl,
	parseGithubBaseUrl,
	validateRequest,
} from "@tapehost/server";
import { db } from "@tapehost/server/db";
import { hasPermission } from "@tapehost/server/services/permission";
import { removeGitProvider } from "@/server/services/git-provider";
import { and, eq, ne } from "drizzle-orm";
import type { NextApiRequest, NextApiResponse } from "next";
import { Octokit } from "octokit";
import { github } from "@/server/db/schema";
import { IS_SERVERLESS } from "@/server/runtime/serverless";
import { syncGitProviderNameFromInstallation } from "@/server/utils/github-installation-display";
import {
	githubSetupRedirectTarget,
	parseGithubSetupState,
} from "@tapehost/server/utils/github-setup-state";
import { getPlatformGithubConfig } from "@/server/utils/platform-github";
import { getPublicAppUrl } from "@/server/utils/public-app-url";

type Query = {
	code: string;
	state: string;
	installation_id: string;
	setup_action: string;
	githubUrl?: string;
};

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	const { code, state, installation_id, githubUrl }: Query = req.query as Query;

	const stateStr = typeof state === "string" ? state : undefined;
	const parsedSetupState = parseGithubSetupState(stateStr);
	let action: "gh_init" | "gh_setup" | null = null;

	if (stateStr) {
		const prefix = stateStr.split(":")[0];
		if (prefix === "gh_init") {
			action = "gh_init";
		} else if (prefix === "gh_setup") {
			action = "gh_setup";
		}
	}

	const installationIdStr =
		installation_id != null && String(installation_id).trim() !== ""
			? String(installation_id)
			: null;

	// GitHub App Setup URL / post-install redirect often omits `state`.
	if (!action && installationIdStr) {
		action = "gh_setup";
	}

	if (!action) {
		return res.status(400).json({ error: "Invalid state" });
	}

	if (action === "gh_init" && !code) {
		return res.status(400).json({ error: "Missing code parameter" });
	}
	if (action === "gh_setup" && !installationIdStr) {
		return res.status(400).json({ error: "Missing installation_id parameter" });
	}

	const { user, session } = await validateRequest(req);

	if (action === "gh_init") {
		if (!user || !session?.activeOrganizationId) {
			return res.status(401).json({ error: "Unauthorized" });
		}
		const ctx = {
			user: { id: user.id },
			session: { activeOrganizationId: session.activeOrganizationId },
		};

		if (!(await hasPermission(ctx, { gitProviders: ["create"] }))) {
			return res.status(403).json({ error: "Forbidden" });
		}
		// Reject before any outbound request: this runs on a GET the user can be
		// linked into, so the host is not trusted.
		const parsed = parseGithubBaseUrl(githubUrl);
		if ("error" in parsed) {
			return res.status(400).json({ error: parsed.error });
		}

		const baseUrl = parsed.url;
		const octokit = new Octokit({ baseUrl: deriveGithubApiUrl(baseUrl) });
		const { data } = await octokit.request(
			"POST /app-manifests/{code}/conversions",
			{
				code: code as string,
			},
		);

		await createGithub(
			{
				name: data.name,
				githubAppName: data.html_url,
				githubAppId: data.id,
				githubClientId: data.client_id,
				githubClientSecret: data.client_secret,
				githubWebhookSecret: data.webhook_secret,
				githubPrivateKey: data.pem,
				githubUrl: baseUrl,
			},
			session.activeOrganizationId,
			user.id,
		);
	} else if (action === "gh_setup") {
		let githubId = parsedSetupState?.githubId ?? null;
		let setupReturnTo = parsedSetupState?.returnTo ?? null;

		if (!githubId) {
			if (!user || !session?.activeOrganizationId) {
				return res.status(401).json({ error: "Unauthorized" });
			}
			const ctx = {
				user: { id: user.id },
				session: { activeOrganizationId: session.activeOrganizationId },
			};
			if (!(await hasPermission(ctx, { gitProviders: ["create"] }))) {
				return res.status(403).json({ error: "Forbidden" });
			}

			const cfg = getPlatformGithubConfig();
			if (!cfg) {
				return res.status(400).json({
					error: "Platform GitHub App is not configured",
				});
			}

			const rows = await db.query.github.findMany({
				where: eq(github.githubAppId, cfg.githubAppId),
				with: { gitProvider: true },
			});
			const orgProvider = rows.find(
				(row) =>
					row.gitProvider.organizationId === session.activeOrganizationId,
			);
			if (!orgProvider) {
				return res.status(404).json({
					error: "GitHub provider not found for this organization",
				});
			}
			githubId = orgProvider.githubId;
		}

		const provider = await db.query.github.findFirst({
			where: eq(github.githubId, githubId),
			with: { gitProvider: true },
		});
		if (!provider) {
			return res.status(404).json({ error: "Github provider not found" });
		}

		if (
			session?.activeOrganizationId &&
			provider.gitProvider.organizationId !== session.activeOrganizationId
		) {
			return res.status(403).json({ error: "Forbidden" });
		}

		const duplicateInstallation = await db.query.github.findFirst({
			where: and(
				eq(github.githubInstallationId, installationIdStr),
				ne(github.githubId, githubId),
			),
			with: { gitProvider: true },
		});

		if (
			duplicateInstallation &&
			duplicateInstallation.gitProvider.organizationId ===
				provider.gitProvider.organizationId
		) {
			await removeGitProvider(provider.gitProvider.gitProviderId);

			const base =
				getPublicAppUrl()?.replace(/\/$/, "") ||
				process.env.BETTER_AUTH_URL?.replace(/\/$/, "") ||
				"";
			const target = githubSetupRedirectTarget({
				basePublicUrl: base,
				serverless: IS_SERVERLESS,
				returnTo: setupReturnTo,
				outcome: "duplicate_installation",
			});
			return res.redirect(307, target);
		}

		await db
			.update(github)
			.set({
				githubInstallationId: installationIdStr,
			})
			.where(eq(github.githubId, githubId))
			.returning();

		await syncGitProviderNameFromInstallation(
			provider.gitProvider.gitProviderId,
			installationIdStr,
		);
	}

	const base =
		getPublicAppUrl()?.replace(/\/$/, "") ||
		process.env.BETTER_AUTH_URL?.replace(/\/$/, "") ||
		"";
	const setupReturnTo =
		action === "gh_setup"
			? (parseGithubSetupState(stateStr)?.returnTo ?? null)
			: null;
	const target = githubSetupRedirectTarget({
		basePublicUrl: base,
		serverless: IS_SERVERLESS,
		returnTo: setupReturnTo,
		outcome: action === "gh_setup" ? "installed" : "none",
	});
	res.redirect(307, target);
}