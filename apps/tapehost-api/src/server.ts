import http from "node:http";
import { IS_MANAGED_CLOUD } from "../server/constants/index.js";
import { IS_SERVERLESS } from "../server/runtime/serverless.js";
import { resolveGithubOAuthCredentials } from "../server/lib/auth-social-credentials.js";
import { getPlatformGithubConfig } from "../server/utils/platform-github.js";
import {
	isAuthEmailDeliveryConfigured,
	resolveAuthEmailFromAddress,
} from "../server/lib/auth-email-delivery.js";
import { getPublicAppUrl } from "../server/utils/public-app-url.js";
import { getPreparedApp } from "./app.js";

const port = Number(process.env.TAPEHOST_API_PORT ?? 4000);
const host = process.env.TAPEHOST_API_HOST ?? "127.0.0.1";

export const startLocalServer = async () => {
	const app = await getPreparedApp();
	const server = http.createServer(app);

	const { attachWebSocketServers } = await import("./wss.js");
	attachWebSocketServers(server);

	if (!IS_MANAGED_CLOUD && !IS_SERVERLESS) {
		const { startDeploymentWorker } = await import(
			"../server/queues/queueSetup.js"
		);
		console.log("Starting in-memory deployment worker");
		await startDeploymentWorker();
	}
	if (IS_SERVERLESS) {
		console.log(
			"Serverless: queue on API; dispatch via /internal/deployment-worker/tick → TAPEHOST_BUILD_WORKER_URL/v1/jobs",
		);
	}

	server.on("error", (err: NodeJS.ErrnoException) => {
		if (err.code === "EADDRINUSE") {
			console.error(
				`tapehost-api: port ${port} is already in use. Run \`node scripts/free-dev-ports.mjs\` or \`pnpm stack:dev\` (frees :4000 first).`,
			);
			process.exit(1);
		}
		throw err;
	});

	server.listen(port, host, () => {
		console.log(`tapehost-api http://${host}:${port}`);
		console.log(`  BETTER_AUTH_URL=${process.env.BETTER_AUTH_URL ?? "(unset)"}`);
		console.log(`  TAPEHOST_RUNTIME=${process.env.TAPEHOST_RUNTIME ?? "(unset)"}`);
		if (process.env.RESEND_API_KEY?.trim()) {
			console.log(
				`  Auth email: Resend (from ${resolveAuthEmailFromAddress() || "(unset — set SMTP_FROM_ADDRESS)"})`,
			);
		} else if (isAuthEmailDeliveryConfigured()) {
			console.log(`  Auth email: SMTP (${process.env.SMTP_SERVER})`);
		} else if (process.env.NODE_ENV === "development") {
			console.log(
				"  Auth email: dev console only (set RESEND_API_KEY for real OTP mail)",
			);
		}
		const publicUrl = getPublicAppUrl();
		if (publicUrl) {
			if (resolveGithubOAuthCredentials()) {
				console.log(
					`  GitHub sign-in callback URL (GitHub App → Identifying and authorizing users → Callback URL): ${publicUrl}/api/auth/callback/github`,
				);
			}
			if (getPlatformGithubConfig()) {
				console.log(
					`  GitHub App setup URL (post-install, not sign-in): ${publicUrl}/api/providers/github/setup`,
				);
				console.log(
					`  Legacy setup URL also supported: ${publicUrl}/api/v1/github/installations/callback`,
				);
			}
		}
	});
};
