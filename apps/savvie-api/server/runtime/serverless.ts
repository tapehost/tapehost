export const IS_SERVERLESS = process.env.SAVVIE_RUNTIME === "serverless";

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
			"DATABASE_URL is required when SAVVIE_RUNTIME=serverless",
		);
	}
}

/** Production serverless must not spawn Go binaries on the API host (Vercel). */
export function allowLocalBuildExecutionOnApi(): boolean {
	return process.env.SAVVIE_DEPLOYMENT_EXECUTE_ON_API === "1";
}

export function requireRemoteSavvieBuildWorker(): void {
	if (!IS_SERVERLESS || allowLocalBuildExecutionOnApi()) {
		return;
	}
	if (!process.env.SAVVIE_BUILD_WORKER_URL?.trim()) {
		throw new Error(
			"SAVVIE_BUILD_WORKER_URL is required when SAVVIE_RUNTIME=serverless (savvie-build HTTP worker on Cloud Run / Lambda / etc.)",
		);
	}
}