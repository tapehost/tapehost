export const GENERIC_DEPLOYMENT_TITLES = new Set([
	"manual deployment",
	"initial deployment",
	"rebuild deployment",
	"retry deployment",
	"redeploy",
]);

export const isGenericDeploymentTitle = (title: string) =>
	GENERIC_DEPLOYMENT_TITLES.has(title.trim().toLowerCase());

/** Legacy CLI deployment title → dashboard label. */
export const normalizeDeploySourceLabel = (title: string) => {
	const t = title.trim();
	if (t.toLowerCase() === "cli deploy") {
		return "tapehost deploy";
	}
	return t;
};

/** Display cap for commit subject/body on deployment UI. */
export const DEPLOYMENT_COMMIT_MESSAGE_MAX_LENGTH = 72;

export function truncateCommitMessage(
	message: string,
	maxLength = DEPLOYMENT_COMMIT_MESSAGE_MAX_LENGTH,
): string {
	const text = message.trim();
	if (text.length <= maxLength) {
		return text;
	}
	const slice = text.slice(0, maxLength);
	const lastSpace = slice.lastIndexOf(" ");
	if (lastSpace > maxLength * 0.6 && lastSpace > 0) {
		return `${slice.slice(0, lastSpace)}…`;
	}
	return `${slice}…`;
}

export type DeploymentCommitInfo = {
	sha: string;
	shortSha: string;
	message: string | null;
};

export function githubCommitUrl(
	owner: string,
	repository: string,
	sha: string,
): string {
	const o = owner.trim();
	const r = repository.trim();
	const h = sha.trim();
	if (!o || !r || !h) {
		throw new Error("githubCommitUrl: owner, repository, and sha required");
	}
	return `https://github.com/${encodeURIComponent(o)}/${encodeURIComponent(r)}/commit/${encodeURIComponent(h)}`;
}

export function deploymentCommitInfo(input: {
	title?: string | null;
	description?: string | null;
	sourceCommitSha?: string | null;
	sourceCommitMessage?: string | null;
}): DeploymentCommitInfo | null {
	const description = input.description?.trim();
	let sha = input.sourceCommitSha?.trim() || null;
	if (!sha && description) {
		const m = description.match(/^(?:Hash|Commit):\s*([0-9a-f]{7,64})/i);
		sha = m?.[1] ?? null;
	}
	if (!sha && description && !/^(?:Hash|Commit):/i.test(description)) {
		const legacy = description.match(/^([0-9a-f]{7,64})$/i);
		sha = legacy?.[1] ?? null;
	}

	let message =
		input.sourceCommitMessage?.trim() ||
		(input.title?.trim() && !isGenericDeploymentTitle(input.title)
			? normalizeDeploySourceLabel(input.title)
			: null) ||
		null;

	if (message && sha && message.toLowerCase() === sha.toLowerCase()) {
		message = null;
	}

	if (!sha && !message) {
		return null;
	}

	const resolvedSha = sha ?? "";
	return {
		sha: resolvedSha,
		shortSha: resolvedSha ? resolvedSha.slice(0, 7) : "",
		message: message ? truncateCommitMessage(message) : null,
	};
}