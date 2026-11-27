import { githubSyntheticEmail } from "./wallet-auth/synthetic-email";

export const resolveGithubOAuthCredentials = () => {
	const clientId =
		process.env.GITHUB_CLIENT_ID?.trim() ||
		process.env.TAPEHOST_GITHUB_CLIENT_ID?.trim();
	const clientSecret =
		process.env.GITHUB_CLIENT_SECRET?.trim() ||
		process.env.TAPEHOST_GITHUB_CLIENT_SECRET?.trim();
	if (!clientId || !clientSecret) {
		return null;
	}
	return { clientId, clientSecret };
};

export const resolveGoogleOAuthCredentials = () => {
	const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
	const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
	if (!clientId || !clientSecret) {
		return null;
	}
	return { clientId, clientSecret };
};

const githubProviderConfig = (creds: { clientId: string; clientSecret: string }) => ({
	...creds,
	scope: ["read:user", "user:email"],
	mapProfileToUser: (profile: { email?: string | null; id?: string | number }) => {
		const trimmed =
			typeof profile.email === "string" ? profile.email.trim() : "";
		if (trimmed) {
			return { email: trimmed };
		}
		const id =
			profile.id !== undefined && profile.id !== null
				? String(profile.id)
				: "unknown";
		return { email: githubSyntheticEmail(id) };
	},
});

export const buildBetterAuthSocialProviders = () => {
	const github = resolveGithubOAuthCredentials();
	const google = resolveGoogleOAuthCredentials();
	return {
		...(github ? { github: githubProviderConfig(github) } : {}),
		...(google ? { google } : {}),
	};
};

export const getAuthLoginProvidersPublic = () => ({
	github: resolveGithubOAuthCredentials() !== null,
	google: resolveGoogleOAuthCredentials() !== null,
});