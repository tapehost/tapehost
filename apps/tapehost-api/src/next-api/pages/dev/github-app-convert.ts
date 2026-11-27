import { execSync } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { NextApiRequest, NextApiResponse } from "next";
import { Octokit } from "octokit";

const isDevBootstrap = () =>
	process.env.NODE_ENV === "development" ||
	process.env.TAPEHOST_ALLOW_DEV_GITHUB_BOOTSTRAP === "1";

const assertBootstrapSecret = (req: NextApiRequest) => {
	const expected = process.env.TAPEHOST_DEV_BOOTSTRAP_SECRET?.trim();
	const provided = String(req.query.secret ?? "");
	if (!expected || provided !== expected) {
		throw new Error("Invalid bootstrap secret");
	}
};

type Conversion = {
	id: number;
	slug?: string;
	client_id: string;
	client_secret: string;
	webhook_secret?: string | null;
	pem: string;
};

export default async function handler(
	req: NextApiRequest,
	res: NextApiResponse,
) {
	if (!isDevBootstrap()) {
		return res.status(404).end();
	}

	if (req.method !== "GET") {
		return res.status(405).end();
	}

	const code = String(req.query.code ?? "");
	if (!code) {
		return res.status(400).send("Missing code");
	}

	try {
		assertBootstrapSecret(req);
	} catch {
		return res.status(403).send("Forbidden");
	}

	let ghToken: string | undefined;
	try {
		ghToken = execSync("gh auth token", { encoding: "utf8" }).trim();
	} catch {
		ghToken = process.env.GITHUB_TOKEN?.trim();
	}
	const octokit = new Octokit(ghToken ? { auth: ghToken } : undefined);
	let data: Conversion;
	try {
		const response = await octokit.request(
			"POST /app-manifests/{code}/conversions",
			{ code },
		);
		data = response.data as Conversion;
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		return res.status(400).send(`Conversion failed: ${message}`);
	}

	if (!data.pem || !data.slug) {
		return res.status(500).send("Incomplete conversion response");
	}

	const appRoot = process.cwd();
	const localDir = path.join(appRoot, ".local");
	mkdirSync(localDir, { recursive: true });

	const pemPath = path.join(localDir, "github-app.pem");
	writeFileSync(pemPath, data.pem, { mode: 0o600 });

	const publicUrl =
		process.env.TAPEHOST_PUBLIC_URL?.trim() ||
		String(req.query.publicUrl ?? "").trim();
	const webhookSecret =
		data.webhook_secret?.trim() ||
		process.env.TAPEHOST_GITHUB_WEBHOOK_SECRET?.trim() ||
		"";

	const envBlock = `
# Platform GitHub App (written by /api/dev/github-app-convert)
TAPEHOST_PUBLIC_URL=${publicUrl}
TAPEHOST_GITHUB_APP_ID=${data.id}
TAPEHOST_GITHUB_APP_SLUG=${data.slug}
TAPEHOST_GITHUB_APP_NAME=Tapehost TapeOut Dev
TAPEHOST_GITHUB_CLIENT_ID=${data.client_id}
TAPEHOST_GITHUB_CLIENT_SECRET=${data.client_secret}
TAPEHOST_GITHUB_WEBHOOK_SECRET=${webhookSecret}
TAPEHOST_GITHUB_PRIVATE_KEY_PATH=.local/github-app.pem
`;

	const envPath = path.join(appRoot, ".env");
	appendFileSync(envPath, envBlock);

	return res.redirect(
		307,
		"/dashboard/settings/git-providers?githubAppConfigured=1",
	);
}