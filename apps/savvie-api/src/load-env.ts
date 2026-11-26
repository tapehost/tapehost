import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { harmonizeOperatorPublishEnv } from "../server/utils/savvie-build/operator-publish-env.js";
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
loadDotenv(path.join(repoRoot, ".env"), false);
loadDotenv(path.join(apiRoot, ".env"), true);

const resolveFromRepo = (relativeOrAbsolute: string) =>
	path.isAbsolute(relativeOrAbsolute)
		? relativeOrAbsolute
		: path.resolve(repoRoot, relativeOrAbsolute);

/** Go platform uses `SAVVIE_GITHUB_APP_*`; Node API uses `SAVVIE_GITHUB_*`. */
const harmonizeGithubEnv = () => {
	if (!process.env.SAVVIE_GITHUB_PRIVATE_KEY?.trim()) {
		const inline = process.env.SAVVIE_GITHUB_APP_PRIVATE_KEY?.trim();
		if (inline) {
			process.env.SAVVIE_GITHUB_PRIVATE_KEY = inline;
		}
	}

	const keyPath =
		process.env.SAVVIE_GITHUB_PRIVATE_KEY_PATH?.trim() ||
		process.env.SAVVIE_GITHUB_APP_PRIVATE_KEY_PATH?.trim();
	if (keyPath) {
		process.env.SAVVIE_GITHUB_PRIVATE_KEY_PATH = resolveFromRepo(keyPath);
	}
};

harmonizeGithubEnv();
harmonizeOperatorPublishEnv(process.env);
harmonizeOperatorSigningAllowlist(process.env, repoRoot);

if (
	!process.env.BETTER_AUTH_URL &&
	process.env.NODE_ENV !== "production"
) {
	process.env.BETTER_AUTH_URL = "http://localhost:5173";
}