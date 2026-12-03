import { updateGithub } from "@tapehost/server";
import { db } from "@tapehost/server/db";
import { createAppAuth } from "@octokit/auth-app";
import { eq } from "drizzle-orm";
import { Octokit } from "octokit";
import { github } from "@/server/db/schema";
import { syncGitProviderNameFromInstallation } from "@/server/utils/github-installation-display";
import type { PlatformGithubConfig } from "@/server/utils/platform-github";

const platformGithubOctokit = (cfg: PlatformGithubConfig) =>
	new Octokit({
		authStrategy: createAppAuth,
		auth: {
			appId: cfg.githubAppId,
			privateKey: cfg.githubPrivateKey,
			clientId: cfg.githubClientId,
			clientSecret: cfg.githubClientSecret,
		},
	});

/** GitHub App installs that are not already linked to a Tapehost github row. */
export const listUnlinkedPlatformInstallationIds = async (
	cfg: PlatformGithubConfig,
): Promise<string[]> => {
	const octokit = platformGithubOctokit(cfg);
	const installations = await octokit.paginate(
		octokit.rest.apps.listInstallations,
	);

	const linkedRows = await db.query.github.findMany({
		where: eq(github.githubAppId, cfg.githubAppId),
		columns: { githubInstallationId: true },
	});
	const linkedIds = new Set(
		linkedRows
			.map((row) => row.githubInstallationId)
			.filter((id): id is string => Boolean(id)),
	);

	return installations
		.map((installation) => String(installation.id))
		.filter((id) => !linkedIds.has(id));
};

/**
 * When the app is already installed on GitHub but the setup callback never ran
 * (e.g. reinstall or stale pending row), attach an unlinked installation id.
 */
export const tryLinkPendingPlatformInstallation = async (
	githubId: string,
	cfg: PlatformGithubConfig,
): Promise<string | null> => {
	const provider = await db.query.github.findFirst({
		where: eq(github.githubId, githubId),
		with: { gitProvider: true },
	});
	if (!provider?.gitProvider || provider.githubInstallationId) {
		return null;
	}

	const unlinked = await listUnlinkedPlatformInstallationIds(cfg);
	const installationId = unlinked.at(-1);
	if (!installationId) {
		return null;
	}

	await updateGithub(githubId, { githubInstallationId: installationId });
	await syncGitProviderNameFromInstallation(
		provider.gitProvider.gitProviderId,
		installationId,
	);

	return installationId;
};