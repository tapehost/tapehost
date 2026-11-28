import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { harmonizeOperatorPublishEnv } from "../server/utils/tapehost-build/operator-publish-env.js";
import { harmonizeOperatorSigningAllowlist } from "../server/utils/harmonize-operator-signing-allowlist.js";

const srcDir = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.join(srcDir, "..");
const repoRoot = path.join(apiRoot, "..", "..");

const loadDotenv = (envPath: string, override: boolean) => {
	if (existsSync(envPath)) {
		config({ path: envPath, override });
	}
};

/** Repo root (platform / tapeout). API `.env` wins on conflicts (e.g. Neon `DATABASE_URL`). */
if (!process.env.VERCEL) {
	loadDotenv(path.join(repoRoot, ".env"), false);
	loadDotenv(path.join(apiRoot, ".env"), true);
}

const resolveFromRepo = (relativeOrAbsolute: string) =>
	path.isAbsolute(relativeOrAbsolute)
		? relativeOrAbsolute
		: path.resolve(repoRoot, relativeOrAbsolute);

/** Go platform uses `TAPEHOST_GITHUB_APP_*`; Node API uses `TAPEHOST_GITHUB_*`. */
const harmonizeGithubEnv = () => {
	if (!process.env.TAPEHOST_GITHUB_PRIVATE_KEY?.trim()) {
		const inline = process.env.TAPEHOST_GITHUB_APP_PRIVATE_KEY?.trim();
		if (inline) {
			process.env.TAPEHOST_GITHUB_PRIVATE_KEY = inline;
		}
	}

	const keyPath =
		process.env.TAPEHOST_GITHUB_PRIVATE_KEY_PATH?.trim() ||
		process.env.TAPEHOST_GITHUB_APP_PRIVATE_KEY_PATH?.trim();
	if (keyPath) {
		process.env.TAPEHOST_GITHUB_PRIVATE_KEY_PATH = resolveFromRepo(keyPath);
	}

	if (
		!process.env.GITHUB_CLIENT_ID?.trim() &&
		process.env.TAPEHOST_GITHUB_CLIENT_ID?.trim()
	) {
		process.env.GITHUB_CLIENT_ID = process.env.TAPEHOST_GITHUB_CLIENT_ID.trim();
	}
	if (
		!process.env.GITHUB_CLIENT_SECRET?.trim() &&
		process.env.TAPEHOST_GITHUB_CLIENT_SECRET?.trim()
	) {
		process.env.GITHUB_CLIENT_SECRET =
			process.env.TAPEHOST_GITHUB_CLIENT_SECRET.trim();
	}
};

harmonizeGithubEnv();

const harmonizeResendEnv = () => {
	if (
		process.env.RESEND_FROM_ADDRESS?.trim() &&
		!process.env.SMTP_FROM_ADDRESS?.trim()
	) {
		process.env.SMTP_FROM_ADDRESS = process.env.RESEND_FROM_ADDRESS.trim();
	}
};

harmonizeResendEnv();
harmonizeOperatorPublishEnv(process.env);
harmonizeOperatorSigningAllowlist(process.env, repoRoot);

if (
	!process.env.BETTER_AUTH_URL &&
	process.env.NODE_ENV !== "production"
) {
	process.env.BETTER_AUTH_URL = "http://localhost:5173";
}

const isLocalDevAuthUrl = (url: string) => {
	try {
		const host = new URL(url).hostname;
		return host === "localhost" || host === "127.0.0.1";
	} catch {
		return false;
	}
};

if (process.env.NODE_ENV !== "production") {
	const authUrl = process.env.BETTER_AUTH_URL?.trim();
	if (authUrl && !process.env.TAPEHOST_PUBLIC_URL?.trim()) {
		process.env.TAPEHOST_PUBLIC_URL = authUrl;
	}

	const publicUrl = process.env.TAPEHOST_PUBLIC_URL?.trim();
	if (
		publicUrl?.includes("ngrok") &&
		authUrl &&
		isLocalDevAuthUrl(authUrl)
	) {
		console.warn(
			"[tapehost-api] TAPEHOST_PUBLIC_URL still points at ngrok; using BETTER_AUTH_URL for local dev.",
		);
		process.env.TAPEHOST_PUBLIC_URL = authUrl;
	}
}