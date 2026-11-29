import { Webhooks } from "@octokit/webhooks";

export interface GithubInstallationRecord {
	githubId: string;
	githubWebhookSecret: string | null;
}

export type VerifyGithubWebhookResult =
	| { status: "missing_secret" }
	| { status: "unauthorized" }
	| { status: "ok"; verifiedGithubIds: string[]; primaryGithubId: string };

export const verifyGithubWebhookInstallation = async ({
	payload,
	signature,
	installations,
}: {
	payload: string;
	signature: string;
	installations: GithubInstallationRecord[];
}): Promise<VerifyGithubWebhookResult> => {
	const withSecret = installations.filter(
		(row): row is { githubId: string; githubWebhookSecret: string } =>
			typeof row.githubWebhookSecret === "string" &&
			row.githubWebhookSecret.length > 0,
	);

	if (withSecret.length === 0) {
		return { status: "missing_secret" };
	}

	const verifiedBySecret = new Map<string, boolean>();
	const verifiedGithubIds: string[] = [];

	for (const row of withSecret) {
		let ok = verifiedBySecret.get(row.githubWebhookSecret);
		if (ok === undefined) {
			const webhooks = new Webhooks({ secret: row.githubWebhookSecret });
			try {
				ok = await webhooks.verify(payload, signature);
			} catch {
				ok = false;
			}
			verifiedBySecret.set(row.githubWebhookSecret, ok);
		}
		if (ok) {
			verifiedGithubIds.push(row.githubId);
		}
	}

	if (verifiedGithubIds.length === 0) {
		return { status: "unauthorized" };
	}

	return {
		status: "ok",
		verifiedGithubIds,
		primaryGithubId: verifiedGithubIds[0]!,
	};
};
