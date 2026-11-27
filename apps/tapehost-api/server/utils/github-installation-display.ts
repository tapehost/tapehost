import { createAppAuth } from "@octokit/auth-app";
import { Octokit } from "octokit";
import { updateGitProvider } from "../services/git-provider";
import {
	getPlatformGithubConfig,
	type PlatformGithubConfig,
} from "./platform-github";

export const fetchInstallationAccountLogin = async (
	installationId: string,
	cfg: PlatformGithubConfig,
): Promise<string | null> => {
	const id = Number(installationId);
	if (!Number.isFinite(id)) {
		return null;
	}

	const octokit = new Octokit({
		authStrategy: createAppAuth,
		auth: {
			appId: cfg.githubAppId,
			privateKey: cfg.githubPrivateKey,
			clientId: cfg.githubClientId,
			clientSecret: cfg.githubClientSecret,
		},
	});

	const { data } = await octokit.rest.apps.getInstallation({
		installation_id: id,
	});

	const account = data.account;
	if (!account || !("login" in account) || !account.login) {
		return null;
	}

	return String(account.login);
};

/** After GitHub App install, store the user/org login as the git provider label. */
export const syncGitProviderNameFromInstallation = async (
	gitProviderId: string,
	installationId: string,
) => {
	const cfg = getPlatformGithubConfig();
	if (!cfg) {
		return null;
	}

	const login = await fetchInstallationAccountLogin(installationId, cfg);
	if (!login) {
		return null;
	}

	await updateGitProvider(gitProviderId, { name: login });
	return login;
};