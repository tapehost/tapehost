export const IS_SERVERLESS = process.env.TAPEHOST_RUNTIME === "serverless";

export class ServerlessBlockedError extends Error {
	readonly code = "SOFTBLOCK";

	constructor(public readonly feature: string) {
		super(`SOFTBLOCK ${feature}`);
		this.name = "ServerlessBlockedError";
	}
}

export function assertDockerAvailable(feature: string): void {
	if (IS_SERVERLESS) {
		throw new ServerlessBlockedError(feature);
	}
}

export function requireDatabaseUrlInServerless(): void {
	if (IS_SERVERLESS && !process.env.DATABASE_URL?.trim()) {
		throw new Error(
			"DATABASE_URL is required when TAPEHOST_RUNTIME=serverless",
		);
	}
}

/** Production serverless must not spawn Go binaries on the API host (Vercel). */
export function allowLocalBuildExecutionOnApi(): boolean {
	return process.env.TAPEHOST_DEPLOYMENT_EXECUTE_ON_API === "1";
}

export function requireRemoteTapehostBuildWorker(): void {
	if (!IS_SERVERLESS || allowLocalBuildExecutionOnApi()) {
		return;
	}
	if (!process.env.TAPEHOST_BUILD_WORKER_URL?.trim()) {
		throw new Error(
			"TAPEHOST_BUILD_WORKER_URL is required when TAPEHOST_RUNTIME=serverless (tapehost-build HTTP worker on Cloud Run / Lambda / etc.)",
		);
	}
}