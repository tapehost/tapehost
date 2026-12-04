import { MAINNET_DEPLOY_UNAVAILABLE_MESSAGE } from "@tapehost/server/lib/deweb-publish/deployment-networks";

const DEFAULT_MAX_ATTEMPTS = 8;

export function resolveDeploymentQueueMaxAttempts(
	env: NodeJS.ProcessEnv = process.env,
): number {
	const raw = env.TAPEHOST_DEPLOYMENT_QUEUE_MAX_ATTEMPTS?.trim();
	if (!raw) {
		return DEFAULT_MAX_ATTEMPTS;
	}
	const n = Number(raw);
	if (!Number.isFinite(n) || n < 1) {
		return DEFAULT_MAX_ATTEMPTS;
	}
	return Math.floor(n);
}

/** Dispatch/build-plan failures that should not return to the head of the FIFO queue. */
export function isNonRetryableDispatchError(message: string): boolean {
	const m = message.trim();
	if (!m) {
		return false;
	}
	if (m === MAINNET_DEPLOY_UNAVAILABLE_MESSAGE) {
		return true;
	}
	const prefixes = [
		"Remote worker supports GitHub, CLI, or Studio source",
		"CLI source upload missing",
		"buildType must be static",
		"Unsupported job type",
		"invalid queue payload",
		"invalid payload json",
		"Project not found",
	];
	return prefixes.some((p) => m.startsWith(p) || m.includes(p));
}

export function shouldTerminalQueueFailure(input: {
	message: string;
	attempt: number;
	maxAttempts?: number;
	env?: NodeJS.ProcessEnv;
}): boolean {
	const max =
		input.maxAttempts ?? resolveDeploymentQueueMaxAttempts(input.env);
	if (input.attempt >= max) {
		return true;
	}
	return isNonRetryableDispatchError(input.message);
}