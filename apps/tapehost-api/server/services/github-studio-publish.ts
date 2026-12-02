import { authGithub, getGithubToken } from "@tapehost/server/utils/providers/github";
import type { Github } from "@tapehost/server/services/github";
import { TRPCError } from "@trpc/server";

export type StudioFile = { path: string; content: string };

const normalizePath = (p: string) => p.replace(/^\/+/, "").replace(/\\/g, "/");

export const createGithubRepoWithFiles = async (opts: {
	github: Github;
	owner: string;
	repoName: string;
	files: StudioFile[];
	branch?: string;
}) => {
	const { github, owner, repoName, files, branch = "main" } = opts;
	if (!files.length) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "No files to publish",
		});
	}

	const octokit = authGithub(github);
	const token = await getGithubToken(octokit);
	const authOctokit = octokit;

	try {
		await authOctokit.rest.repos.get({ owner, repo: repoName });
	} catch {
		try {
			await authOctokit.rest.repos.createInOrg({
				org: owner,
				name: repoName,
				private: true,
				auto_init: false,
			});
		} catch {
			await authOctokit.request("POST /user/repos", {
				name: repoName,
				private: true,
				auto_init: false,
			});
		}
	}

	let parentSha: string | undefined;
	try {
		const { data: ref } = await authOctokit.rest.git.getRef({
			owner,
			repo: repoName,
			ref: `heads/${branch}`,
		});
		parentSha = ref.object.sha;
	} catch {
		// no branch yet
	}

	const blobs = await Promise.all(
		files.map(async (file) => {
			const { data } = await authOctokit.rest.git.createBlob({
				owner,
				repo: repoName,
				content: Buffer.from(file.content, "utf8").toString("base64"),
				encoding: "base64",
			});
			return {
				path: normalizePath(file.path),
				mode: "100644" as const,
				type: "blob" as const,
				sha: data.sha,
			};
		}),
	);

	const { data: tree } = await authOctokit.rest.git.createTree({
		owner,
		repo: repoName,
		tree: blobs,
		base_tree: parentSha
			? (
					await authOctokit.rest.git.getCommit({
						owner,
						repo: repoName,
						commit_sha: parentSha,
					})
				).data.tree.sha
			: undefined,
	});

	const { data: commit } = await authOctokit.rest.git.createCommit({
		owner,
		repo: repoName,
		message: "Publish from Tapehost Studio",
		tree: tree.sha,
		parents: parentSha ? [parentSha] : [],
	});

	if (parentSha) {
		await authOctokit.rest.git.updateRef({
			owner,
			repo: repoName,
			ref: `heads/${branch}`,
			sha: commit.sha,
		});
	} else {
		await authOctokit.rest.git.createRef({
			owner,
			repo: repoName,
			ref: `refs/heads/${branch}`,
			sha: commit.sha,
		});
	}

	return {
		owner,
		repo: repoName,
		branch,
		commitSha: commit.sha,
		githubHtmlUrl: `https://github.com/${owner}/${repoName}`,
		token,
	};
};