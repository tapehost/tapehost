import { readFileSync } from "node:fs";

export type PlatformGithubConfig = {
	name: string;
	githubAppName: string;
	githubAppId: number;
	githubClientId: string;
	githubClientSecret: string;
	githubWebhookSecret: string;
	githubPrivateKey: string;
	githubUrl: string;
	appSlug: string;
};

const loadPrivateKey = (): string | null => {
	const inline = process.env.SAVVIE_GITHUB_PRIVATE_KEY?.trim();
	if (inline) {
		return inline.replace(/\\n/g, "\n");
	}
	const path = process.env.SAVVIE_GITHUB_PRIVATE_KEY_PATH?.trim();
	if (path) {
		return readFileSync(path, "utf8");
	}
	return null;
};

export const getPlatformGithubConfig = (): PlatformGithubConfig | null => {
	const appId = Number(process.env.SAVVIE_GITHUB_APP_ID);
	const clientId = process.env.SAVVIE_GITHUB_CLIENT_ID?.trim();
	const clientSecret = process.env.SAVVIE_GITHUB_CLIENT_SECRET?.trim();
	const webhookSecret = process.env.SAVVIE_GITHUB_WEBHOOK_SECRET?.trim();
	const privateKey = loadPrivateKey();
	const appSlug = process.env.SAVVIE_GITHUB_APP_SLUG?.trim();

	if (
		!Number.isFinite(appId) ||
		!clientId ||
		!clientSecret ||
		!webhookSecret ||
		!privateKey ||
		!appSlug
	) {
		return null;
	}

	const githubAppName = `https://github.com/apps/${appSlug}`;

	return {
		name: process.env.SAVVIE_GITHUB_APP_NAME?.trim() || "Savvie TapeOut",
		githubAppName,
		githubAppId: appId,
		githubClientId: clientId,
		githubClientSecret: clientSecret,
		githubWebhookSecret: webhookSecret,
		githubPrivateKey: privateKey,
		githubUrl: "https://github.com",
		appSlug,
	};
};

export const githubAppInstallUrl = (appSlug: string, state: string) =>
	`https://github.com/apps/${appSlug}/installations/new?state=${encodeURIComponent(state)}`;