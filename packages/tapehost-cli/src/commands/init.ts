import * as p from "@clack/prompts";
import open from "open";
import { defineCommand } from "citty";
import { saveProjectLink } from "../lib/config";
import { slugify } from "../lib/slug";
import { resolveWebUrl } from "../lib/config";
import { createTapehostClient } from "../lib/trpc";

export const initCommand = defineCommand({
	meta: { description: "Create a serverless DeWEB project and link this directory" },
	async run() {
		p.log.info(
			"Tip: run `tapehost deploy` from your app folder to publish without Git first.",
		);
		const client = createTapehostClient();
		const providers = await client.github.githubProviders.query();
		if (providers.length === 0) {
			p.log.warn("No GitHub account connected.");
			const connect = await client.github.connectPlatformGithub.mutate({
				additionalInstallation: true,
			});
			if (connect.installUrl) {
				p.log.info(`Open to connect GitHub:\n${connect.installUrl}`);
				await open(connect.installUrl).catch(() => undefined);
			}
			p.cancel("Connect GitHub in the dashboard, then run `tapehost init` again.");
			process.exit(1);
		}

		const githubId = await p.select({
			message: "GitHub account",
			options: providers.map((g) => ({
				value: g.githubId,
				label: g.gitProvider?.name || g.githubId,
			})),
		});
		if (p.isCancel(githubId)) {
			p.cancel("Cancelled");
			process.exit(0);
		}

		const repos = await client.github.getGithubRepositories.query({
			githubId: String(githubId),
		});
		if (repos.length === 0) {
			p.cancel("No repositories found for this installation.");
			process.exit(1);
		}

		const repo = await p.select({
			message: "Repository",
			options: repos.map((r) => ({
				value: r.full_name,
				label: r.full_name,
			})),
		});
		if (p.isCancel(repo)) {
			p.cancel("Cancelled");
			process.exit(0);
		}

		const [owner, name] = String(repo).split("/");
		const repoMeta = repos.find((r) => r.full_name === repo);
		const defaultBranch = repoMeta?.default_branch || "main";

		const branches = await client.github.getGithubBranches.query({
			githubId: String(githubId),
			owner: owner!,
			repository: name!,
		});

		const branchNames =
			branches.length > 0
				? branches.map((b) => (typeof b === "string" ? b : b.name))
				: [defaultBranch];
		const branch = await p.select({
			message: "Branch",
			options: branchNames.map((b) => ({
				value: b,
				label: b,
			})),
		});
		if (p.isCancel(branch)) {
			p.cancel("Cancelled");
			process.exit(0);
		}

		const projectName = await p.text({
			message: "Project name",
			placeholder: name,
			defaultValue: name,
			validate: (v) => (v?.trim() ? undefined : "Required"),
		});
		if (p.isCancel(projectName)) {
			p.cancel("Cancelled");
			process.exit(0);
		}

		const buildPath = await p.text({
			message: "Root directory",
			placeholder: "/",
			defaultValue: "/",
		});
		if (p.isCancel(buildPath)) {
			p.cancel("Cancelled");
			process.exit(0);
		}

		const spinner = p.spinner();
		spinner.start("Creating project…");

		const created = await client.project.create.mutate({
			name: String(projectName).trim(),
			description: "",
		});

		const projectId = created.project.projectId;
		const environmentId = created.environment.environmentId;
		const appSlug = slugify(String(projectName));

		const app = await client.application.create.mutate({
			name: String(projectName).trim(),
			appName: appSlug,
			description: "",
			environmentId,
			tapeoutServiceKind: "deweb_frontend",
		});

		await client.application.saveGithubProvider.mutate({
			applicationId: app.applicationId,
			githubId: String(githubId),
			owner: owner!,
			repository: name!,
			branch: String(branch),
			buildPath: String(buildPath || "/"),
			watchPaths: [],
			triggerType: "push",
			enableSubmodules: false,
		});

		saveProjectLink({
			applicationId: app.applicationId,
			projectId,
			environmentId,
			defaultNetwork: "operator-testnet-1952",
		});

		spinner.stop("Project created");
		const web = resolveWebUrl();
		p.log.success(`Dashboard: ${web}/project/${projectId}?tab=deployments`);
		p.outro(
			`Linked ${app.appName}. Run \`tapehost deploy\` to publish from GitHub.`,
		);
	},
});